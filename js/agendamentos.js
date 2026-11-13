
/* ==========================================
   OFICINA DO CORTE
   GESTÃO DE AGENDAMENTOS
   SUPABASE + REMARCAÇÃO
========================================== */

(() => {
  "use strict";

  let registros = [];
  let servicos = [];
  let selecionado = null;
  let salvando = false;
  let versao = 0;
  let consultaAtual = 0;
  let abortador = null;
  let clientePromise = null;
  let tabelaAtiva = null;
  let abrirRemarcacaoAtual = null;

  const $ = id => document.getElementById(id);

  const moeda = valor =>
    Number(valor || 0).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL"
    });

  const normalizar = valor =>
    String(valor ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();

  const hora = valor =>
    String(valor ?? "").slice(0, 5);

  const dataBR = valor =>
    /^\d{4}-\d{2}-\d{2}$/.test(String(valor))
      ? `${valor.slice(8, 10)}/${valor.slice(5, 7)}/${valor.slice(0, 4)}`
      : "-";

  const status = item =>
    item.status || "Confirmado";

  const pago = item =>
    item.pagamento?.status || "Pendente";

  const ativo = (v = versao) =>
    v === versao &&
    tabelaAtiva !== null &&
    $("tabelaAgendamentos") === tabelaAtiva;

  const formasPagamento = [
    "PIX",
    "Dinheiro",
    "Cartão de débito",
    "Cartão de crédito"
  ];

  // ======================================
  // SUPABASE
  // ======================================

  function clienteSupabase() {
    if (!clientePromise) {
      clientePromise = import("./supabase-config.js")
        .then(modulo => modulo.supabase)
        .catch(erro => {
          clientePromise = null;
          throw erro;
        });
    }

    return clientePromise;
  }

  async function verificarAcesso(supabase) {
    const { data, error } =
      await supabase.auth.getUser();

    if (error || !data?.user) {
      throw new Error(
        "Sessão expirada. Entre novamente."
      );
    }

    const resultado = await supabase
      .from("proprietarios")
      .select("user_id")
      .eq("user_id", data.user.id)
      .maybeSingle();

    if (resultado.error) {
      throw new Error(resultado.error.message);
    }

    if (!resultado.data) {
      throw new Error(
        "Usuário sem permissão de proprietário."
      );
    }
  }

  // ======================================
  // DATAS E HORÁRIOS
  // ======================================

  function dataHoje() {
    const partes = new Intl.DateTimeFormat(
      "en-US",
      {
        timeZone: "America/Fortaleza",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      }
    ).formatToParts(new Date());

    const obter = tipo =>
      partes.find(p => p.type === tipo)?.value;

    return (
      `${obter("year")}-` +
      `${obter("month")}-` +
      `${obter("day")}`
    );
  }

  function agoraEmMinutos() {
    const partes = new Intl.DateTimeFormat(
      "en-GB",
      {
        timeZone: "America/Fortaleza",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
      }
    ).formatToParts(new Date());

    const obter = tipo =>
      Number(
        partes.find(p => p.type === tipo)?.value
      );

    return obter("hour") * 60 + obter("minute");
  }

  function minutos(horario) {
    const partes = String(horario).split(":");
    const h = Number(partes[0]);
    const m = Number(partes[1]);

    if (
      !Number.isInteger(h) ||
      !Number.isInteger(m) ||
      h < 0 ||
      h > 23 ||
      m < 0 ||
      m > 59
    ) {
      return NaN;
    }

    return h * 60 + m;
  }

  function formatarMinutos(total) {
    return (
      String(Math.floor(total / 60)).padStart(2, "0") +
      ":" +
      String(total % 60).padStart(2, "0")
    );
  }

  function diaDaSemana(data) {
    const [ano, mes, dia] =
      data.split("-").map(Number);

    return new Date(
      Date.UTC(ano, mes - 1, dia)
    ).getUTCDay();
  }
  
  function atendimentoJaIniciou(registro) {
    if (!registro?.data || !registro?.horario) {
      return false;
    }

    const hoje = dataHoje();

    if (registro.data < hoje) return true;
    if (registro.data > hoje) return false;

    const horarioAtendimento = minutos(registro.horario);

    return (
      Number.isFinite(horarioAtendimento) &&
      horarioAtendimento <= agoraEmMinutos()
    );
  }


  // ======================================
  // CONSULTAR AGENDAMENTOS
  // ======================================

  async function consultar(v) {
    const supabase = await clienteSupabase();

    if (!ativo(v)) return null;

    await verificarAcesso(supabase);

    if (!ativo(v)) return null;

    const resultado = [];
    const tamanho = 500;

    for (let inicio = 0; ativo(v); inicio += tamanho) {
      const { data, error } = await supabase
        .from("agendamentos")
        .select(
          "id,cliente,telefone,servico,preco," +
          "data,horario,duracao,status,pagamento,criado_em"
        )
        .order("id", { ascending: true })
        .range(inicio, inicio + tamanho - 1);

      if (!ativo(v)) return null;

      if (error) throw new Error(error.message);

      resultado.push(...(data || []));

      if ((data || []).length < tamanho) break;
    }

    return resultado;
  }

  async function atualizar() {
    if (!ativo()) return;

    const v = versao;
    const id = ++consultaAtual;

    try {
      const dados = await consultar(v);

      if (
        !ativo(v) ||
        id !== consultaAtual ||
        dados === null
      ) {
        return;
      }

      registros = dados;
      renderizar();

    } catch (erro) {
      if (!ativo(v) || id !== consultaAtual) return;

      console.error(
        "Erro ao carregar agendamentos:",
        erro
      );

      aviso(
        "Não foi possível consultar o Supabase: " +
        erro.message
      );
    }
  }

  // ======================================
  // TABELA E INDICADORES
  // ======================================

  function celula(linha, texto) {
    const td = document.createElement("td");
    td.textContent = String(texto ?? "-");
    linha.appendChild(td);
    return td;
  }

  function etiqueta(linha, texto, classe) {
    const td = document.createElement("td");
    const span = document.createElement("span");

    span.className = classe;
    span.textContent = texto;

    td.appendChild(span);
    linha.appendChild(td);
  }

  function botao(texto, classe, executar) {
    const elemento = document.createElement("button");

    elemento.type = "button";
    elemento.className = `acao ${classe}`.trim();
    elemento.textContent = texto;
    elemento.disabled = salvando;

    elemento.addEventListener("click", () => {
      if (!salvando) executar();
    });

    return elemento;
  }

  function bloquearAcoes(bloquear) {
    tabelaAtiva?.querySelectorAll("button")
      .forEach(elemento => {
        elemento.disabled = bloquear;
      });
  }

  function aviso(texto) {
    const elemento = $("mensagemVazia");
    if (!elemento) return;

    elemento.textContent = texto;
    elemento.hidden = false;
  }

  function indicadores() {
    if (!ativo()) return;

    $("totalAgendamentos").textContent =
      registros.length;

    $("totalConfirmados").textContent =
      registros.filter(
        item => status(item) === "Confirmado"
      ).length;

    $("totalConcluidos").textContent =
      registros.filter(
        item => status(item) === "Concluído"
      ).length;

    const receita = registros.reduce((total, item) => {
      if (
        status(item) !== "Concluído" ||
        pago(item) !== "Recebido"
      ) {
        return total;
      }

      const valor = Number(
        item.pagamento?.valorRecebido ?? item.preco
      );

      return total + (
        Number.isFinite(valor) && valor >= 0
          ? valor
          : 0
      );
    }, 0);

    $("totalRecebido").textContent = moeda(receita);
  }

  function renderizar() {
    if (!ativo()) return;

    indicadores();

    const termo = normalizar(
      $("pesquisa").value.trim()
    );

    const filtroStatus = $("filtroStatus").value;
    const filtroData = $("filtroData").value;

    const filtrados = registros
      .filter(item => {
        const texto = normalizar(
          `${item.cliente || ""} ` +
          `${item.telefone || ""} ` +
          `${item.servico || ""}`
        );

        return (
          texto.includes(termo) &&
          (
            filtroStatus === "Todos" ||
            status(item) === filtroStatus
          ) &&
          (
            !filtroData ||
            item.data === filtroData
          )
        );
      })
      .sort((a, b) =>
        `${a.data}T${hora(a.horario)}`
          .localeCompare(
            `${b.data}T${hora(b.horario)}`
          )
      );

    tabelaAtiva.replaceChildren();

    $("mensagemVazia").hidden =
      filtrados.length > 0;

    $("mensagemVazia").textContent =
      "Nenhum agendamento encontrado.";

    const classes = {
      "Confirmado": "status status-confirmado",
      "Concluído": "status status-concluido",
      "Cancelado": "status status-cancelado",
      "Não compareceu": "status status-falta"
    };

    for (const item of filtrados) {
      const linha = document.createElement("tr");

      celula(linha, item.cliente || "Não informado");
      celula(linha, item.servico || "Não informado");
      celula(linha, dataBR(item.data));
      celula(linha, hora(item.horario));
      celula(linha, moeda(item.preco));

      etiqueta(
        linha,
        status(item),
        classes[status(item)] || "status"
      );

      etiqueta(
        linha,
        pago(item),
        pago(item) === "Recebido"
          ? "pagamento pagamento-recebido"
          : "pagamento pagamento-pendente"
      );

      const td = document.createElement("td");
      const grupo = document.createElement("div");

      grupo.className = "acoes";

      if (status(item) === "Confirmado") {
        grupo.appendChild(
          botao("Concluir", "", () =>
            abrirConclusao(item.id)
          )
        );

        grupo.appendChild(
          botao("Remarcar", "", () =>
            abrirRemarcacaoAtual?.(item.id)
          )
        );

      
        grupo.appendChild(
          botao("Falta", "", () =>
            alterarStatus(item.id, "Não compareceu")
          )
        );

        grupo.appendChild(
          botao("Cancelar", "acao-perigo", () =>
            alterarStatus(item.id, "Cancelado")
          )
        );

      } else if (
        status(item) === "Concluído" &&
        pago(item) === "Pendente"
      ) {
        grupo.appendChild(
          botao("Registrar pagamento", "", () =>
            registrarPagamento(item.id)
          )
        );

      } else {
        grupo.textContent = "—";
      }

      td.appendChild(grupo);
      linha.appendChild(td);
      tabelaAtiva.appendChild(linha);
    }
  }

  // ======================================
  // ATUALIZAR REGISTRO
  // ======================================

  async function atualizarRegistro(
    id,
    statusEsperado,
    alteracoes
  ) {
    const supabase = await clienteSupabase();

    await verificarAcesso(supabase);

    const { data, error } = await supabase
      .from("agendamentos")
      .update(alteracoes)
      .eq("id", id)
      .eq("status", statusEsperado)
      .select("id");

    if (error) throw new Error(error.message);

    if (!data?.length) {
      throw new Error(
        "Registro já alterado ou acesso não permitido."
      );
    }
  }

  // ======================================
  // CANCELAMENTO E FALTAS
  // ======================================

  async function alterarStatus(id, novoStatus) {
    if (salvando || !ativo()) return;

    const mensagem =
      novoStatus === "Cancelado"
        ? "Deseja cancelar este agendamento?"
        : "Confirma que o cliente não compareceu?";

    if (!confirm(mensagem)) return;

    salvando = true;
    bloquearAcoes(true);

    const v = versao;

    try {
      await atualizarRegistro(
        id,
        "Confirmado",
        { status: novoStatus }
      );

      if (ativo(v)) await atualizar();

    } catch (erro) {
      console.error(erro);

      if (ativo(v)) {
        alert(
          "Não foi possível atualizar: " +
          erro.message
        );

        await atualizar();
      }

    } finally {
      salvando = false;
      if (ativo(v)) renderizar();
    }
  }

  // ======================================
  // CONCLUIR ATENDIMENTO
  // ======================================

  function abrirConclusao(id) {
    if (salvando || !ativo()) return;

    const registro = registros.find(
      item => String(item.id) === String(id)
    );

    if (
      !registro ||
      status(registro) !== "Confirmado"
    ) {
      alert("Agendamento indisponível.");
      return;
    }

    selecionado = id;

    $("resumoAtendimento").textContent =
      `${registro.cliente} — ` +
      `${registro.servico} — ` +
      moeda(registro.preco);

    $("situacaoPagamento").value = "Recebido";
    $("formaPagamento").value = "PIX";

    atualizarForma();
    $("modalAtendimento").showModal();
  }

  function atualizarForma() {
    if (!ativo()) return;

    const recebido =
      $("situacaoPagamento").value === "Recebido";

    $("grupoFormaPagamento").hidden = !recebido;
    $("formaPagamento").disabled = !recebido;
  }

  async function concluir(evento) {
    evento.preventDefault();

    if (
      salvando ||
      selecionado === null ||
      !ativo()
    ) {
      return;
    }

    const id = selecionado;

    const registro = registros.find(
      item => String(item.id) === String(id)
    );

    if (
      !registro ||
      status(registro) !== "Confirmado"
    ) {
      return;
    }

    const recebido =
      $("situacaoPagamento").value === "Recebido";

    const forma = $("formaPagamento").value;

    if (
      recebido &&
      !formasPagamento.includes(forma)
    ) {
      alert("Forma de pagamento inválida.");
      return;
    }

    const valor = Number(registro.preco);

    if (!Number.isFinite(valor) || valor < 0) {
      alert("Preço inválido.");
      return;
    }

    const pagamento = {
      status: recebido ? "Recebido" : "Pendente",
      forma: recebido ? forma : null,
      valorRecebido: recebido ? valor : 0,
      recebidoEm: recebido
        ? new Date().toISOString()
        : null
    };

    salvando = true;
    bloquearAcoes(true);

    const v = versao;

    const enviar = $("formAtendimento")
      .querySelector('[type="submit"]');

    if (enviar) enviar.disabled = true;

    try {
      await atualizarRegistro(
        id,
        "Confirmado",
        {
          status: "Concluído",
          pagamento
        }
      );

      if (ativo(v)) {
        $("modalAtendimento").close();
        selecionado = null;

        await atualizar();

        alert(
          "Atendimento concluído com sucesso!"
        );
      }

    } catch (erro) {
      console.error(erro);

      if (ativo(v)) {
        alert(
          "Erro ao concluir: " +
          erro.message
        );

        await atualizar();
      }

    } finally {
      salvando = false;

      if (ativo(v)) {
        if (enviar) enviar.disabled = false;
        renderizar();
      }
    }
  }

  // ======================================
  // REGISTRAR PAGAMENTO
  // ======================================

  async function registrarPagamento(id) {
    if (salvando || !ativo()) return;

    const registro = registros.find(
      item => String(item.id) === String(id)
    );

    if (
      !registro ||
      status(registro) !== "Concluído" ||
      pago(registro) !== "Pendente"
    ) {
      alert("Pagamento indisponível.");
      return;
    }

    const resposta = prompt(
      "Informe a forma de pagamento:\n" +
      formasPagamento.join(", "),
      "PIX"
    );

    if (resposta === null) return;

    const forma = formasPagamento.find(
      item =>
        normalizar(item) ===
        normalizar(resposta.trim())
    );

    if (!forma) {
      alert("Forma de pagamento inválida.");
      return;
    }

    const valor = Number(registro.preco);

    if (!Number.isFinite(valor) || valor < 0) {
      alert("Preço inválido.");
      return;
    }

    if (!confirm(
      "Confirma o recebimento de " +
      moeda(valor) + "?"
    )) {
      return;
    }

    salvando = true;
    bloquearAcoes(true);

    const v = versao;

    try {
      const supabase = await clienteSupabase();

      await verificarAcesso(supabase);

      const { data, error } = await supabase
        .from("agendamentos")
        .update({
          pagamento: {
            status: "Recebido",
            forma,
            valorRecebido: valor,
            recebidoEm: new Date().toISOString()
          }
        })
        .eq("id", id)
        .eq("status", "Concluído")
        .contains("pagamento", {
          status: "Pendente"
        })
        .select("id");

      if (error) throw new Error(error.message);

      if (!data?.length) {
        throw new Error(
          "Pagamento já alterado ou acesso não permitido."
        );
      }

      if (ativo(v)) {
        await atualizar();
        alert("Pagamento registrado com sucesso!");
      }

    } catch (erro) {
      console.error(erro);

      if (ativo(v)) {
        alert(
          "Erro ao registrar pagamento: " +
          erro.message
        );

        await atualizar();
      }

    } finally {
      salvando = false;
      if (ativo(v)) renderizar();
    }
  }

  // ======================================
  // CONSULTAR CONFIGURAÇÕES E OCUPAÇÃO
  // ======================================

  async function buscarDadosDisponibilidade(
    supabase,
    data
  ) {
    
    const respostaConfig = await supabase
      .rpc("consultar_configuracoes_publicas")
      .single();

    if (respostaConfig.error) {
      throw respostaConfig.error;
    }

    const reservas = [];
    const tamanho = 500;

    for (let inicio = 0; ; inicio += tamanho) {
      const resposta = await supabase
        .from("agendamentos")
        .select("id,horario,duracao,status")
        .eq("data", data)
        .order("id", { ascending: true })
        .range(inicio, inicio + tamanho - 1);

      if (resposta.error) throw resposta.error;

      reservas.push(...(resposta.data || []));

      if ((resposta.data || []).length < tamanho) {
        break;
      }
    }

    return {
      config: respostaConfig.data,
      reservas
    };
  }

  function calcularHorarios({
    data,
    duracao,
    config,
    reservas,
    ignorarId = null
  }) {
    const intervalo = Number(
      config.intervalo_agendamento
    );

    const antecedencia = Number(
      config.antecedencia_minima || 0
    );

    if (
      !Number.isInteger(intervalo) ||
      intervalo < 1 ||
      !Number.isInteger(duracao) ||
      duracao < 1 ||
      !Number.isFinite(antecedencia) ||
      antecedencia < 0
    ) {
      throw new Error(
        "Configurações de horário inválidas."
      );
    }

    const dia = config.horarios?.[diaDaSemana(data)];

    const bloqueios = reservas
      .filter(
        item =>
          String(item.id) !== String(ignorarId)
      )
      .filter(
        item =>
          ![
            "Cancelado",
            "Não compareceu"
          ].includes(item.status)
      )
      .map(item => ({
        inicio: minutos(item.horario),
        fim:
          minutos(item.horario) +
          Number(item.duracao)
      }));

    const horarios = [];
    const vistos = new Set();

    if (
      !dia?.ativo ||
      data < dataHoje()
    ) {
      return horarios;
    }

    for (const periodo of (dia.periodos || [])) {
      const inicio = minutos(periodo.inicio);
      const fim = minutos(periodo.fim);

      if (
        !Number.isFinite(inicio) ||
        !Number.isFinite(fim) ||
        fim <= inicio
      ) {
        continue;
      }

      for (
        let h = inicio;
        h + duracao <= fim;
        h += intervalo
      ) {
        if (
          data === dataHoje() &&
          h <= agoraEmMinutos() + antecedencia
        ) {
          continue;
        }

        const conflito = bloqueios.some(
          bloqueio =>
            h < bloqueio.fim &&
            h + duracao > bloqueio.inicio
        );

        if (conflito) continue;

        const valor = formatarMinutos(h);

        if (vistos.has(valor)) continue;

        vistos.add(valor);
        horarios.push(valor);
      }
    }

    return horarios;
  }

  // ======================================
  // NOVO AGENDAMENTO
  // ======================================

  function configurarNovoAgendamento(signal) {
    const ids = [
      "abrirNovoAgendamento",
      "modalNovoAgendamento",
      "formNovoAgendamento",
      "novoCliente",
      "novoTelefone",
      "novoServico",
      "novaData",
      "novoHorario",
      "horarioDisponivel",
      "usarHorarioPersonalizado",
      "mensagemDisponibilidade",
      "resumoNovoServico",
      "autorizarExcecao",
      "mensagemNovoAgendamento",
      "fecharNovoAgendamento",
      "salvarNovoAgendamento"
    ];

    if (!ids.every(id => $(id))) {
      console.warn(
        "Elementos do novo agendamento ausentes."
      );
      return;
    }

    const modal = $("modalNovoAgendamento");
    const formulario = $("formNovoAgendamento");

    const salvarBotao = $("salvarNovoAgendamento");
    const fecharBotao = $("fecharNovoAgendamento");

    const mensagem = $("mensagemNovoAgendamento");
    const lista = $("horarioDisponivel");
    const campoHora = $("novoHorario");

    const personalizado =
      $("usarHorarioPersonalizado");

    const informacao =
      $("mensagemDisponibilidade");

    let enviando = false;
    let abertura = 0;
    let busca = 0;

    function mostrarMensagem(
      texto,
      tipo = "erro"
    ) {
      mensagem.textContent = texto;
      mensagem.className =
        `mensagem-novo-agendamento ${tipo}`;
      mensagem.hidden = false;
    }

    function servicoSelecionado() {
      return servicos.find(
        item =>
          String(item.id) ===
          $("novoServico").value
      );
    }

    function atualizarResumo() {
      const servico = servicoSelecionado();

      $("resumoNovoServico").textContent =
        servico
          ? `${servico.nome} — ` +
            `${moeda(servico.preco)} — ` +
            `${servico.duracao} minutos`
          : "Selecione um serviço para visualizar o valor e a duração.";
    }

    function limparHorarios(
      texto = "Selecione um serviço e uma data"
    ) {
      lista.replaceChildren(
        new Option(texto, "")
      );

      lista.disabled = true;

      if (!personalizado.checked) {
        campoHora.value = "";
      }

      informacao.textContent = texto;
    }

    async function consultarHorarios() {
      const idBusca = ++busca;
      const v = versao;
      const a = abertura;

      const servico = servicoSelecionado();
      const data = $("novaData").value;

      if (personalizado.checked) return;

      limparHorarios(
        "Consultando horários disponíveis..."
      );

      if (!servico || !data) {
        limparHorarios();
        return;
      }

      try {
        const supabase = await clienteSupabase();

        await verificarAcesso(supabase);

        const dados = await buscarDadosDisponibilidade(
          supabase,
          data
        );

        if (
          signal.aborted ||
          !ativo(v) ||
          !modal.open ||
          a !== abertura ||
          idBusca !== busca ||
          personalizado.checked
        ) {
          return;
        }

        const duracao = Number(
          servico.duracao ??
          dados.config.duracao_padrao ??
          30
        );

        const horarios = calcularHorarios({
          data,
          duracao,
          config: dados.config,
          reservas: dados.reservas
        });

        const opcoes = [
          new Option(
            "Selecione um horário disponível",
            ""
          ),
          ...horarios.map(
            valor => new Option(valor, valor)
          )
        ];

        lista.replaceChildren(...opcoes);
        lista.disabled = horarios.length === 0;

        informacao.textContent =
          horarios.length
            ? `${horarios.length} horário(s) disponível(is). Escolha um na lista.`
            : "Não há horários normais livres nesta data.";

      } catch (erro) {
        if (
          signal.aborted ||
          !ativo(v) ||
          a !== abertura ||
          idBusca !== busca
        ) {
          return;
        }

        console.error(erro);

        limparHorarios(
          "Erro ao consultar: " + erro.message
        );
      }
    }

    function mudarModo() {
      const manual = personalizado.checked;

      campoHora.readOnly = !manual;
      lista.disabled =
        manual || lista.options.length <= 1;

      campoHora.value = "";

      if (manual) {
        ++busca;

        informacao.textContent =
          "Digite um horário personalizado. " +
          "Se estiver fora das regras, autorize a exceção.";

        campoHora.focus();
      } else {
        consultarHorarios();
      }
    }

    async function abrir() {
      if (
        !ativo() ||
        salvando ||
        enviando
      ) {
        return;
      }

      const a = ++abertura;
      const v = versao;

      formulario.reset();
      delete formulario.dataset.concluido;

      mensagem.hidden = true;
      servicos = [];

      campoHora.readOnly = true;

      $("novoServico").replaceChildren(
        new Option("Carregando serviços...", "")
      );

      $("novoServico").disabled = true;

      $("novaData").min = dataHoje();
      $("novaData").value = dataHoje();

      salvarBotao.disabled = false;

      limparHorarios();
      atualizarResumo();

      modal.showModal();

      try {
        const supabase = await clienteSupabase();

        await verificarAcesso(supabase);

        const { data, error } = await supabase
          .from("servicos")
          .select("id,nome,preco,duracao")
          .eq("ativo", true)
          .order("nome", { ascending: true });

        if (error) throw error;

        if (
          signal.aborted ||
          !ativo(v) ||
          !modal.open ||
          a !== abertura
        ) {
          return;
        }

        servicos = data || [];

        const opcoes = [
          new Option("Selecione um serviço", "")
        ];

        for (const servico of servicos) {
          opcoes.push(
            new Option(
              servico.nome,
              String(servico.id)
            )
          );
        }

        $("novoServico").replaceChildren(
          ...opcoes
        );

        $("novoServico").disabled = false;

        if (!servicos.length) {
          mostrarMensagem(
            "Não há serviços ativos cadastrados."
          );
        }

      } catch (erro) {
        console.error(erro);

        if (
          !signal.aborted &&
          ativo(v) &&
          modal.open &&
          a === abertura
        ) {
          mostrarMensagem(
            "Erro ao carregar serviços: " +
            erro.message
          );
        }
      }
    }

    function fechar() {
      if (enviando) return;

      abertura++;
      busca++;
      modal.close();
    }

    async function salvar(evento) {
      evento.preventDefault();

      if (
        enviando ||
        salvando ||
        !ativo() ||
        formulario.dataset.concluido === "sim"
      ) {
        return;
      }

      const v = versao;
      const servico = servicoSelecionado();

      const cliente =
        $("novoCliente").value.trim();

      const telefone =
        $("novoTelefone").value.replace(/\D/g, "");

      const data = $("novaData").value;
      const horario = campoHora.value;

      const excecao =
        $("autorizarExcecao").checked;

      if (!servico) {
        mostrarMensagem(
          "Selecione um serviço ativo."
        );
        return;
      }

      if (cliente.length < 5) {
        mostrarMensagem(
          "Informe o nome completo do cliente."
        );
        return;
      }

      if (!/^\d{10,11}$/.test(telefone)) {
        mostrarMensagem(
          "Informe um telefone com 10 ou 11 dígitos."
        );
        return;
      }

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(data) ||
        !/^\d{2}:\d{2}$/.test(horario) ||
        !Number.isFinite(minutos(horario))
      ) {
        mostrarMensagem(
          "Informe data e horário válidos."
        );
        return;
      }

      if (data < dataHoje()) {
        mostrarMensagem(
          "Escolha uma data atual ou futura."
        );
        return;
      }

      if (
        !personalizado.checked &&
        (
          lista.disabled ||
          lista.value !== horario
        )
      ) {
        mostrarMensagem(
          "Escolha um horário da lista."
        );
        return;
      }

      if (
        excecao &&
        !confirm(
          "Autoriza uma exceção às regras normais? " +
          "Horários ocupados continuarão bloqueados."
        )
      ) {
        return;
      }

      enviando = true;
      salvando = true;

      salvarBotao.disabled = true;
      fecharBotao.disabled = true;

      bloquearAcoes(true);

      mostrarMensagem(
        "Salvando agendamento...",
        ""
      );

      try {
        const supabase = await clienteSupabase();

        await verificarAcesso(supabase);

        const { data: idCriado, error } =
          await supabase.rpc(
            "criar_agendamento_admin",
            {
              p_servico_id: Number(servico.id),
              p_data: data,
              p_horario: horario,
              p_cliente: cliente,
              p_telefone: telefone,
              p_autorizar_excecao: excecao
            }
          );

        if (error) throw error;

        if (!idCriado) {
          throw new Error(
            "O banco não confirmou o agendamento."
          );
        }

        if (signal.aborted || !ativo(v)) return;

        mostrarMensagem(
          "Agendamento confirmado com sucesso!",
          "sucesso"
        );

        formulario.dataset.concluido = "sim";

        await atualizar();

      } catch (erro) {
        console.error(erro);

        if (!signal.aborted && ativo(v)) {
          mostrarMensagem(
            "Não foi possível agendar: " +
            erro.message
          );

          if (!personalizado.checked) {
            consultarHorarios();
          }
        }

      } finally {
        enviando = false;
        salvando = false;

        if (!signal.aborted && ativo(v)) {
          fecharBotao.disabled = false;

          salvarBotao.disabled =
            formulario.dataset.concluido === "sim";

          renderizar();
        }
      }
    }

    $("abrirNovoAgendamento").addEventListener(
      "click",
      abrir,
      { signal }
    );

    fecharBotao.addEventListener(
      "click",
      fechar,
      { signal }
    );

    $("novoServico").addEventListener(
      "change",
      () => {
        atualizarResumo();
        consultarHorarios();
      },
      { signal }
    );

    $("novaData").addEventListener(
      "change",
      consultarHorarios,
      { signal }
    );

    lista.addEventListener(
      "change",
      () => {
        campoHora.value = lista.value;
      },
      { signal }
    );

    personalizado.addEventListener(
      "change",
      mudarModo,
      { signal }
    );

    formulario.addEventListener(
      "submit",
      salvar,
      { signal }
    );

    modal.addEventListener(
      "cancel",
      evento => {
        if (enviando) evento.preventDefault();
      },
      { signal }
    );

    modal.addEventListener(
      "close",
      () => {
        abertura++;
        busca++;
        delete formulario.dataset.concluido;
      },
      { signal }
    );

    signal.addEventListener(
      "abort",
      () => {
        abertura++;
        busca++;

        if (modal.open) modal.close();
      },
      { once: true }
    );

    console.log(
      "Novo agendamento: eventos conectados."
    );
  }

  // ======================================
  // REMARCAR AGENDAMENTO
  // ======================================

  function configurarRemarcacao(signal) {
    const ids = [
      "modalRemarcarAgendamento",
      "formRemarcarAgendamento",
      "remarcarId",
      "remarcarCliente",
      "remarcarServico",
      "remarcarPreco",
      "remarcarDuracao",
      "remarcarDataAtual",
      "remarcarHorarioAtual",
      "remarcarNovaData",
      "remarcarHorarioDisponivel",
      "mensagemDisponibilidadeRemarcacao",
      "resumoRemarcacao",
      "mensagemRemarcacao",
      "fecharRemarcacao",
      "salvarRemarcacao"
    ];

    if (!ids.every(id => $(id))) {
      console.warn(
        "Elementos da remarcação ausentes."
      );
      return;
    }

    const modal = $("modalRemarcarAgendamento");
    const formulario = $("formRemarcarAgendamento");

    const campoData = $("remarcarNovaData");
    const campoHorario =
      $("remarcarHorarioDisponivel");

    const mensagem = $("mensagemRemarcacao");
    const informacao =
      $("mensagemDisponibilidadeRemarcacao");

    const salvarBotao = $("salvarRemarcacao");
    const fecharBotao = $("fecharRemarcacao");

    let registro = null;
    let buscando = 0;
    let enviando = false;
    let disponiveis = new Set();

    function informar(texto, tipo = "") {
      mensagem.textContent = texto;
      mensagem.className =
        `mensagem-novo-agendamento ${tipo}`;
      mensagem.hidden = !texto;
    }

    function limparHorarios(
      texto = "Selecione uma nova data"
    ) {
      ++buscando;
      disponiveis.clear();

      campoHorario.replaceChildren(
        new Option(texto, "")
      );

      campoHorario.disabled = true;
      informacao.textContent = texto;
    }

    function atualizarResumo() {
      if (!registro) return;

      const novaData = campoData.value;
      const novoHorario = campoHorario.value;

      $("resumoRemarcacao").textContent =
        novoHorario
          ? `De ${dataBR(registro.data)} às ` +
            `${hora(registro.horario)} para ` +
            `${dataBR(novaData)} às ${novoHorario}. ` +
            `Serviço mantido: ${registro.servico}.`
          : `${registro.servico} — ` +
            `${moeda(registro.preco)} — ` +
            `${registro.duracao} minutos.`;
    }

    async function consultarDisponibilidade() {
      limparHorarios(
        "Consultando horários disponíveis..."
      );

      const idBusca = buscando;
      const v = versao;
      const data = campoData.value;
      const atual = registro;

      if (
        !atual ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data)
      ) {
        limparHorarios();
        return;
      }

      if (data < dataHoje()) {
        limparHorarios(
          "Escolha uma data atual ou futura"
        );

        informar(
          "Não é possível remarcar para uma data passada.",
          "erro"
        );

        return;
      }

      informar("");
      informacao.textContent =
        "Consultando horários disponíveis...";

      try {
        const supabase = await clienteSupabase();

        await verificarAcesso(supabase);

        const respostaAtual = await supabase
          .from("agendamentos")
          .select("id,duracao,status")
          .eq("id", atual.id)
          .single();

        if (respostaAtual.error) {
          throw respostaAtual.error;
        }

        if (
          respostaAtual.data.status !== "Confirmado"
        ) {
          throw new Error(
            "Este atendimento não está mais confirmado."
          );
        }

        const dados = await buscarDadosDisponibilidade(
          supabase,
          data
        );

        if (
          signal.aborted ||
          !ativo(v) ||
          !modal.open ||
          idBusca !== buscando ||
          registro?.id !== atual.id
        ) {
          return;
        }

        const duracao = Number(
          respostaAtual.data.duracao ??
          dados.config.duracao_padrao ??
          30
        );

        const horarios = calcularHorarios({
          data,
          duracao,
          config: dados.config,
          reservas: dados.reservas,
          ignorarId: atual.id
        });

        disponiveis = new Set(horarios);

        campoHorario.replaceChildren(
          new Option(
            "Selecione um horário disponível",
            ""
          ),
          ...horarios.map(
            valor => new Option(valor, valor)
          )
        );

        campoHorario.disabled =
          horarios.length === 0;

        informacao.textContent =
          horarios.length
            ? `${horarios.length} horário(s) disponível(is) para remarcação.`
            : "Não há horários disponíveis nesta data.";

        atualizarResumo();

      } catch (erro) {
        if (
          signal.aborted ||
          !ativo(v) ||
          idBusca !== buscando
        ) {
          return;
        }

        console.error(
          "Erro na disponibilidade da remarcação:",
          erro
        );

        limparHorarios(
          "Erro ao consultar horários"
        );

        informar(
          "Não foi possível consultar: " +
          erro.message,
          "erro"
        );
      }
    }

    function abrir(id) {
      if (!ativo() || salvando || enviando) return;

      const item = registros.find(
        registro =>
          String(registro.id) === String(id)
      );

      if (
        !item ||
        status(item) !== "Confirmado"
      ) {
        alert(
          "Somente agendamentos confirmados podem ser remarcados."
        );
        return;
      }

      registro = item;
      formulario.reset();

      $("remarcarId").value = item.id;
      $("remarcarCliente").value =
        item.cliente || "";

      $("remarcarServico").value =
        item.servico || "";

      $("remarcarPreco").value =
        moeda(item.preco);

      $("remarcarDuracao").value =
        `${item.duracao} minutos`;

      $("remarcarDataAtual").value =
        dataBR(item.data);

      $("remarcarHorarioAtual").value =
        hora(item.horario);

      campoData.min = dataHoje();

      campoData.value =
        item.data >= dataHoje()
          ? item.data
          : dataHoje();

      salvarBotao.disabled = false;
      fecharBotao.disabled = false;

      limparHorarios();
      informar("");

      atualizarResumo();

      modal.showModal();

      consultarDisponibilidade();
    }

    async function confirmar(evento) {
      evento.preventDefault();

      if (
        enviando ||
        salvando ||
        !ativo() ||
        !registro
      ) {
        return;
      }

      const atual = registro;
      const novaData = campoData.value;
      const novoHorario = campoHorario.value;

      if (
        novaData < dataHoje() ||
        !disponiveis.has(novoHorario)
      ) {
        informar(
          "Selecione uma data e um horário disponíveis.",
          "erro"
        );
        return;
      }

      if (
        novaData === atual.data &&
        novoHorario === hora(atual.horario)
      ) {
        informar(
          "Escolha uma data ou horário diferente do atual.",
          "erro"
        );
        return;
      }

      if (!confirm(
        `Remarcar ${atual.cliente} para ` +
        `${dataBR(novaData)} às ${novoHorario}?`
      )) {
        return;
      }

      enviando = true;
      salvando = true;

      salvarBotao.disabled = true;
      fecharBotao.disabled = true;

      bloquearAcoes(true);

      informar("Salvando remarcação...");

      const v = versao;

      try {
        const supabase = await clienteSupabase();

        await verificarAcesso(supabase);

        const { error } = await supabase.rpc(
          "remarcar_agendamento_admin",
          {
            p_agendamento_id: atual.id,
            p_data: novaData,
            p_horario: novoHorario
          }
        );

        if (error) throw error;

        if (
          !ativo(v) ||
          signal.aborted
        ) {
          return;
        }

        await atualizar();

        modal.close();

        alert(
          "Agendamento remarcado com sucesso!"
        );

      } catch (erro) {
        console.error(
          "Erro ao remarcar:",
          erro
        );

        if (ativo(v) && !signal.aborted) {
          informar(
            "Não foi possível remarcar: " +
            erro.message,
            "erro"
          );

          await consultarDisponibilidade();
        }

      } finally {
        enviando = false;
        salvando = false;

        if (ativo(v) && !signal.aborted) {
          salvarBotao.disabled = false;
          fecharBotao.disabled = false;
          renderizar();
        }
      }
    }

    abrirRemarcacaoAtual = abrir;

    campoData.addEventListener(
      "change",
      consultarDisponibilidade,
      { signal }
    );

    campoHorario.addEventListener(
      "change",
      atualizarResumo,
      { signal }
    );

    formulario.addEventListener(
      "submit",
      confirmar,
      { signal }
    );

    fecharBotao.addEventListener(
      "click",
      () => {
        if (!enviando) modal.close();
      },
      { signal }
    );

    modal.addEventListener(
      "cancel",
      evento => {
        if (enviando) evento.preventDefault();
      },
      { signal }
    );

    modal.addEventListener(
      "close",
      () => {
        limparHorarios();
        registro = null;
      },
      { signal }
    );

    signal.addEventListener(
      "abort",
      () => {
        abrirRemarcacaoAtual = null;
        if (modal.open) modal.close();
      },
      { once: true }
    );

    console.log(
      "Remarcação: eventos conectados."
    );
  }

  // ======================================
  // INICIALIZAR MÓDULO
  // ======================================

  function iniciar() {
    destruir();

    const ids = [
      "tabelaAgendamentos",
      "pesquisa",
      "filtroStatus",
      "filtroData",
      "limparFiltros",
      "mensagemVazia",
      "totalAgendamentos",
      "totalConfirmados",
      "totalConcluidos",
      "totalRecebido",
      "modalAtendimento",
      "formAtendimento",
      "resumoAtendimento",
      "situacaoPagamento",
      "formaPagamento",
      "grupoFormaPagamento",
      "fecharModal"
    ];

    if (!ids.every(id => $(id))) {
      console.warn(
        "Elementos do módulo Agendamentos ausentes."
      );
      return;
    }

    tabelaAtiva = $("tabelaAgendamentos");
    abortador = new AbortController();

    const signal = abortador.signal;

    configurarNovoAgendamento(signal);
    configurarRemarcacao(signal);

    $("pesquisa").addEventListener(
      "input",
      renderizar,
      { signal }
    );

    $("filtroStatus").addEventListener(
      "change",
      renderizar,
      { signal }
    );

    $("filtroData").addEventListener(
      "change",
      renderizar,
      { signal }
    );

    $("limparFiltros").addEventListener(
      "click",
      () => {
        $("pesquisa").value = "";
        $("filtroStatus").value = "Todos";
        $("filtroData").value = "";
        renderizar();
      },
      { signal }
    );

    $("situacaoPagamento").addEventListener(
      "change",
      atualizarForma,
      { signal }
    );

    $("fecharModal").addEventListener(
      "click",
      () => {
        if (salvando) return;

        $("modalAtendimento").close();
        selecionado = null;
      },
      { signal }
    );

    $("modalAtendimento").addEventListener(
      "cancel",
      evento => {
        if (salvando) evento.preventDefault();
      },
      { signal }
    );

    $("modalAtendimento").addEventListener(
      "close",
      () => {
        selecionado = null;
      },
      { signal }
    );

    $("formAtendimento").addEventListener(
      "submit",
      concluir,
      { signal }
    );

    window.addEventListener(
      "focus",
      atualizar,
      { signal }
    );

    document.addEventListener(
      "visibilitychange",
      () => {
        if (!document.hidden) atualizar();
      },
      { signal }
    );

    tabelaAtiva.replaceChildren();

    aviso(
      "Carregando agendamentos do Supabase..."
    );

    atualizar();

    console.log(
      "Agendamentos: módulo inicializado."
    );
  }

  // ======================================
  // ENCERRAR MÓDULO
  // ======================================

  function destruir() {
    versao++;
    consultaAtual++;

    if (abortador) {
      abortador.abort();
      abortador = null;
    }

    const modal = $("modalAtendimento");

    if (modal?.open) {
      modal.close();
    }

    selecionado = null;
    registros = [];
    servicos = [];
    tabelaAtiva = null;
    abrirRemarcacaoAtual = null;
  }

  // ======================================
  // API DO MÓDULO
  // ======================================

  window.OficinaAgendamentos = {
    iniciar,
    atualizar,
    destruir,

    abrirRemarcacao(id) {
      abrirRemarcacaoAtual?.(id);
    }
  };

  // Inicialização ao abrir diretamente
  // a página de Agendamentos.

  if ($("tabelaAgendamentos")) {
    iniciar();
  }

})();