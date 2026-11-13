
/* ==========================================
   OFICINA DO CORTE
   FILA DE ESPERA - SUPABASE

   COMPATÍVEL COM:
   - ABERTURA DIRETA
   - NAVEGAÇÃO DINÂMICA
   - IMPORTAÇÃO DE MÓDULOS
========================================== */

(() => {
    "use strict";

    /* ======================================
       1. CONFIGURAÇÕES
    ====================================== */

    const CHAVE_SERVICOS = "servicosOficinaDoCorte";

    // CORREÇÃO:
    // document.currentScript pode ser null
    // quando o navegador usa import().
    //
    // Como as páginas ficam em /pages/
    // e o JavaScript em /js/, usamos
    // uma URL independente de currentScript.

    const URL_SUPABASE = new URL(
        "../js/supabase-config.js",
        document.baseURI
    ).href;

    let supabasePromise = null;

    let fila = [];
    let elementos = {};
    let controlador = null;

    let clienteEmFinalizacao = null;
    let clienteEmRecebimento = null;

    let operacaoEmAndamento = false;
    let geracao = 0;
    let moduloIniciado = false;

    const $ = id => document.getElementById(id);

    const IDS = [
        "corpoFila",
        "filaVazia",
        "corpoHistorico",
        "historicoVazio",
        "pesquisaHistorico",
        "filtroHistorico",
        "totalHistorico",
        "totalFila",
        "totalAguardando",
        "totalAtendimento",
        "totalFinalizados",
        "btnNovoCliente",
        "btnChamarProximo",
        "modalCliente",
        "formCliente",
        "filaNome",
        "filaServico",
        "btnFecharModal",
        "btnCancelarModal",
        "modalPagamento",
        "formPagamento",
        "pagamentoSituacao",
        "pagamentoForma",
        "grupoFormaPagamento",
        "pagamentoCliente",
        "pagamentoServico",
        "pagamentoValor",
        "btnFecharPagamento",
        "btnCancelarPagamento",
        "modalRecebimento",
        "formRecebimento",
        "recebimentoForma",
        "recebimentoCliente",
        "recebimentoServico",
        "recebimentoValor",
        "btnFecharRecebimento",
        "btnCancelarRecebimento"
    ];

    function el(id) {
        return elementos[id] || $(id);
    }

    /* ======================================
       2. CONEXÃO COM SUPABASE
    ====================================== */

    async function obterSupabase() {
        if (!supabasePromise) {
            supabasePromise = import(URL_SUPABASE)
                .then(modulo => {
                    if (!modulo.supabase) {
                        throw new Error(
                            "Supabase não exportado."
                        );
                    }

                    return modulo.supabase;
                })
                .catch(erro => {
                    supabasePromise = null;
                    throw erro;
                });
        }

        return supabasePromise;
    }

    /* ======================================
       3. TRATAMENTO DE ERROS
    ====================================== */

    function mostrarErro(erro, mensagem) {
        console.error(mensagem, erro);

        alert(
            mensagem +
            (erro?.message
                ? "\n" + erro.message
                : "")
        );
    }

    async function executarOperacao(acao) {
        if (operacaoEmAndamento) {
            return;
        }

        operacaoEmAndamento = true;

        try {
            await acao();
        } catch (erro) {
            mostrarErro(
                erro,
                "Não foi possível concluir a operação."
            );
        } finally {
            operacaoEmAndamento = false;
        }
    }

    /* ======================================
       4. FORMATAÇÃO
    ====================================== */

    function formatarMoeda(valor) {
        const numero = Number(valor);

        return (
            Number.isFinite(numero) ? numero : 0
        ).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        });
    }

    function formatarDataHora(valor) {
        if (!valor) return "—";

        const data = new Date(valor);

        if (Number.isNaN(data.getTime())) {
            return "—";
        }

        return data.toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "America/Fortaleza"
        });
    }

    function formatarHora(valor) {
        if (!valor) return "—";

        const data = new Date(valor);

        if (Number.isNaN(data.getTime())) {
            return "—";
        }

        return data.toLocaleTimeString("pt-BR", {
            hour: "2-digit",
            minute: "2-digit",
            timeZone: "America/Fortaleza"
        });
    }

    function dataLocal(valor = new Date()) {
        const data = new Date(valor);

        if (Number.isNaN(data.getTime())) {
            return "";
        }

        const partes = new Intl.DateTimeFormat(
            "en-US",
            {
                timeZone: "America/Fortaleza",
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            }
        ).formatToParts(data);

        const obter = tipo =>
            partes.find(
                parte => parte.type === tipo
            )?.value;

        return (
            obter("year") + "-" +
            obter("month") + "-" +
            obter("day")
        );
    }

    function dataHoje() {
        return dataLocal();
    }

    function dataRegistro(valor) {
        return valor ? dataLocal(valor) : "";
    }

    function valorValido(valor) {
        return (
            valor !== null &&
            valor !== undefined &&
            valor !== "" &&
            Number.isFinite(Number(valor)) &&
            Number(valor) >= 0
        );
    }

    function obterDuracao(valor) {
        const duracao = Number(valor);

        return (
            Number.isInteger(duracao) &&
            duracao > 0 &&
            duracao <= 480
        )
            ? duracao
            : 30;
    }

    /* ======================================
       5. CONVERTER REGISTROS
    ====================================== */

    function converterRegistro(item) {
        const pagamento =
            item.pagamento &&
            typeof item.pagamento === "object"
                ? item.pagamento
                : {};

        return {
            id: item.id,
            nome: item.nome,
            servico: item.servico,
            servicoId: item.servico_id,
            preco: Number(item.preco),
            duracao: Number(item.duracao),
            chegadaEm: item.chegada_em,
            iniciadoEm: item.iniciado_em,
            finalizadoEm: item.finalizado_em,
            desistiuEm: item.desistiu_em,
            status: item.status,
            pagamento,
            idLocal: item.id_local
        };
    }

    /* ======================================
       6. CARREGAR FILA DO SUPABASE
    ====================================== */

    async function carregarFilaRemota() {
        const versaoConsulta = ++geracao;

        try {
            const supabase = await obterSupabase();

            const { data, error } = await supabase
                .from("fila_espera")
                .select(`
                    id,
                    nome,
                    servico,
                    servico_id,
                    preco,
                    duracao,
                    chegada_em,
                    iniciado_em,
                    finalizado_em,
                    desistiu_em,
                    status,
                    pagamento,
                    id_local
                `)
                .order("chegada_em", {
                    ascending: true
                });

            if (error) {
                throw error;
            }

            if (
                versaoConsulta !== geracao ||
                !moduloIniciado ||
                !el("corpoFila")?.isConnected
            ) {
                return;
            }

            fila = (data || []).map(
                converterRegistro
            );

            atualizarTelas();

            console.log(
                "Fila carregada do Supabase:",
                fila.length,
                "registros."
            );

        } catch (erro) {
            if (
                versaoConsulta === geracao &&
                moduloIniciado
            ) {
                mostrarErro(
                    erro,
                    "Erro ao carregar a fila do Supabase."
                );
            }
        }
    }

    /* ======================================
       7. ALTERAR CLIENTE
    ====================================== */

    async function alterarCliente(
        cliente,
        alteracoes
    ) {
        const supabase = await obterSupabase();

        const { data, error } = await supabase
            .from("fila_espera")
            .update(alteracoes)
            .eq("id", cliente.id)
            .eq("status", cliente.status)
            .select("id");

        if (error) {
            throw error;
        }

        if (!data?.length) {
            throw new Error(
                "O atendimento foi alterado em outra sessão. " +
                "Atualize a fila."
            );
        }

        await carregarFilaRemota();
    }

    /* ======================================
       8. SERVIÇOS
    ====================================== */

    function buscarServicos() {
        const texto = localStorage.getItem(
            CHAVE_SERVICOS
        );

        if (!texto) {
            return [];
        }

        const dados = JSON.parse(texto);

        if (!Array.isArray(dados)) {
            throw new Error(
                "Cadastro de serviços inválido."
            );
        }

        return dados.filter(item =>
            item &&
            item.ativo === true &&
            typeof item.nome === "string"
        );
    }

    function preencherServicos() {
        const campo = el("filaServico");

        campo.replaceChildren();

        campo.appendChild(
            new Option(
                "Selecione um serviço",
                ""
            )
        );

        buscarServicos().forEach(servico => {
            campo.appendChild(
                new Option(
                    servico.nome +
                    " — " +
                    formatarMoeda(servico.preco),
                    String(servico.id)
                )
            );
        });
    }

    /* ======================================
       9. COMPONENTES DAS TABELAS
    ====================================== */

    function criarCelula(texto) {
        const td = document.createElement("td");

        td.textContent = String(
            texto ?? "—"
        );

        return td;
    }

    function criarBotao(texto, executar) {
        const botao =
            document.createElement("button");

        botao.type = "button";
        botao.className = "fila-acao";
        botao.textContent = texto;

        botao.addEventListener(
            "click",
            executar
        );

        return botao;
    }

    function criarEtiqueta(situacao) {
        const span =
            document.createElement("span");

        const classes = {
            "Aguardando": "aguardando",
            "Em atendimento": "em-atendimento",
            "Finalizado": "finalizado",
            "Desistiu": "desistiu"
        };

        span.className =
            "fila-status " +
            (classes[situacao] || "");

        span.textContent =
            situacao || "Desconhecido";

        return span;
    }

    function criarInfoPagamento(cliente) {
        const td = document.createElement("td");
        const span = document.createElement("span");

        const pagamento = cliente.pagamento || {};

        const situacao =
            pagamento.situacao ||
            (
                pagamento.status === "Recebido"
                    ? "Pago"
                    : pagamento.status
            );

        if (situacao === "Pago") {
            span.className =
                "pagamento-status pago";

            span.textContent = "Pago";

        } else if (situacao === "Pendente") {
            span.className =
                "pagamento-status pendente";

            span.textContent = "Pendente";

        } else {
            span.className =
                "pagamento-status nao-registrado";

            span.textContent =
                cliente.status === "Finalizado"
                    ? "Não registrado"
                    : "—";
        }

        td.appendChild(span);

        if (
            situacao === "Pago" ||
            situacao === "Pendente"
        ) {
            const detalhe =
                document.createElement("small");

            detalhe.className =
                "pagamento-detalhe";

            const valor =
                pagamento.valor ??
                cliente.preco;

            detalhe.textContent =
                (
                    situacao === "Pago"
                        ? (
                            pagamento.forma ||
                            "Forma não informada"
                        ) + " · "
                        : ""
                ) +
                formatarMoeda(valor);

            td.appendChild(detalhe);
        }

        return td;
    }

    /* ======================================
       10. INDICADORES
    ====================================== */

    function atualizarIndicadores() {
        el("totalFila").textContent =
            fila.filter(item =>
                [
                    "Aguardando",
                    "Em atendimento"
                ].includes(item.status)
            ).length;

        el("totalAguardando").textContent =
            fila.filter(item =>
                item.status === "Aguardando"
            ).length;

        el("totalAtendimento").textContent =
            fila.filter(item =>
                item.status === "Em atendimento"
            ).length;

        const hoje = dataHoje();

        el("totalFinalizados").textContent =
            fila.filter(item =>
                item.status === "Finalizado" &&
                item.finalizadoEm &&
                dataRegistro(
                    item.finalizadoEm
                ) === hoje
            ).length;
    }

    /* ======================================
       11. RENDERIZAR FILA ATIVA
    ====================================== */

    function renderizarFila() {
        const corpo = el("corpoFila");

        if (!corpo) {
            return;
        }

        corpo.replaceChildren();

        const ativos = fila.filter(item =>
            [
                "Aguardando",
                "Em atendimento"
            ].includes(item.status)
        ).sort((a, b) =>
            new Date(a.chegadaEm) -
            new Date(b.chegadaEm)
        );

        el("filaVazia").hidden =
            ativos.length > 0;

        ativos.forEach((cliente, indice) => {
            const linha =
                document.createElement("tr");

            linha.append(
                criarCelula(indice + 1),
                criarCelula(cliente.nome),
                criarCelula(cliente.servico),
                criarCelula(
                    formatarHora(cliente.chegadaEm)
                )
            );

            const status =
                document.createElement("td");

            status.appendChild(
                criarEtiqueta(cliente.status)
            );

            const acoes =
                document.createElement("td");

            if (cliente.status === "Aguardando") {
                acoes.append(
                    criarBotao(
                        "Iniciar",
                        () => iniciarAtendimento(
                            cliente.id
                        )
                    ),
                    criarBotao(
                        "Remover",
                        () => removerDaFila(
                            cliente.id
                        )
                    )
                );
            }

            if (
                cliente.status ===
                "Em atendimento"
            ) {
                acoes.appendChild(
                    criarBotao(
                        "Finalizar",
                        () => abrirPagamento(
                            cliente.id
                        )
                    )
                );
            }

            linha.append(
                status,
                acoes
            );

            corpo.appendChild(linha);
        });

        atualizarIndicadores();
    }

    /* ======================================
       12. HISTÓRICO DA FILA
    ====================================== */

    function renderizarHistorico() {
        const corpo = el("corpoHistorico");

        if (!corpo) {
            return;
        }

        corpo.replaceChildren();

        const pesquisa =
            el("pesquisaHistorico")
                .value
                .trim()
                .toLocaleLowerCase("pt-BR");

        const filtro =
            el("filtroHistorico").value;

        const registros = fila.filter(item => {
            const texto = (
                String(item.nome || "") +
                " " +
                String(item.servico || "")
            ).toLocaleLowerCase("pt-BR");

            return (
                texto.includes(pesquisa) &&
                (
                    filtro === "Todos" ||
                    item.status === filtro
                )
            );
        }).sort((a, b) =>
            new Date(b.chegadaEm) -
            new Date(a.chegadaEm)
        );

        el("totalHistorico").textContent =
            registros.length +
            (
                registros.length === 1
                    ? " registro"
                    : " registros"
            );

        el("historicoVazio").hidden =
            registros.length > 0;

        registros.forEach(cliente => {
            const linha =
                document.createElement("tr");

            linha.append(
                criarCelula(cliente.nome),
                criarCelula(cliente.servico),
                criarCelula(
                    formatarDataHora(
                        cliente.chegadaEm
                    )
                ),
                criarCelula(
                    formatarDataHora(
                        cliente.iniciadoEm
                    )
                ),
                criarCelula(
                    formatarDataHora(
                        cliente.finalizadoEm ||
                        cliente.desistiuEm
                    )
                )
            );

            const status =
                document.createElement("td");

            status.appendChild(
                criarEtiqueta(cliente.status)
            );

            const pagamento =
                criarInfoPagamento(cliente);

            const acoes =
                document.createElement("td");

            const situacao =
                cliente.pagamento?.situacao ||
                (
                    cliente.pagamento?.status ===
                    "Recebido"
                        ? "Pago"
                        : cliente.pagamento?.status
                );

            if (
                cliente.status === "Finalizado" &&
                situacao !== "Pago" &&
                (
                    !situacao ||
                    situacao === "Pendente"
                )
            ) {
                const botao = criarBotao(
                    situacao === "Pendente"
                        ? "Receber pagamento"
                        : "Registrar pagamento",
                    () => abrirRecebimento(
                        cliente.id
                    )
                );

                botao.classList.add(
                    "botao-receber"
                );

                acoes.appendChild(botao);
            } else {
                acoes.textContent = "—";
            }

            linha.append(
                status,
                pagamento,
                acoes
            );

            corpo.appendChild(linha);
        });
    }

    function atualizarTelas() {
        if (!el("corpoFila")) {
            return;
        }

        renderizarFila();
        renderizarHistorico();
    }

    /* ======================================
       13. MODAL DE NOVO CLIENTE
    ====================================== */

    function abrirModal() {
        try {
            preencherServicos();

            el("formCliente").reset();

            el("modalCliente").hidden = false;

            el("filaNome").focus();

        } catch (erro) {
            mostrarErro(
                erro,
                "Não foi possível carregar os serviços."
            );
        }
    }

    function fecharModal() {
        el("modalCliente").hidden = true;
    }

    /* ======================================
       14. CADASTRAR CLIENTE
    ====================================== */

    function cadastrarCliente(evento) {
        evento.preventDefault();

        void executarOperacao(async () => {
            const nome =
                el("filaNome").value.trim();

            const idServico =
                el("filaServico").value;

            const servico =
                buscarServicos().find(item =>
                    String(item.id) === idServico
                );

            if (
                nome.length < 2 ||
                !servico
            ) {
                throw new Error(
                    "Preencha os dados do cliente " +
                    "e selecione um serviço."
                );
            }

            if (!valorValido(servico.preco)) {
                throw new Error(
                    "O preço do serviço é inválido."
                );
            }

            const supabase =
                await obterSupabase();

            const { error } = await supabase
                .from("fila_espera")
                .insert({
                    nome,
                    servico: servico.nome,
                    servico_id: String(servico.id),
                    preco: Number(servico.preco),
                    duracao: obterDuracao(
                        servico.duracao
                    ),
                    status: "Aguardando",
                    pagamento: {}
                });

            if (error) {
                throw error;
            }

            fecharModal();

            await carregarFilaRemota();

            alert(
                "Cliente adicionado à fila com sucesso!"
            );
        });
    }

    /* ======================================
       15. INICIAR ATENDIMENTO
    ====================================== */

    function iniciarAtendimento(id) {
        const cliente = fila.find(item =>
            item.id === id
        );

        if (
            !cliente ||
            cliente.status !== "Aguardando"
        ) {
            return;
        }

        void executarOperacao(async () => {
            const supabase =
                await obterSupabase();

            const { error } = await supabase.rpc(
                "iniciar_atendimento_fila",
                {
                    p_fila_id: id
                }
            );

            if (error) {
                throw error;
            }

            await carregarFilaRemota();

            alert(
                "Atendimento iniciado com sucesso!"
            );
        });
    }

    function chamarProximo() {
        const proximo = fila.filter(item =>
            item.status === "Aguardando"
        ).sort((a, b) =>
            new Date(a.chegadaEm) -
            new Date(b.chegadaEm)
        )[0];

        if (!proximo) {
            alert(
                "Nenhum cliente aguardando."
            );

            return;
        }

        iniciarAtendimento(proximo.id);
    }

    /* ======================================
       16. REMOVER DA FILA
    ====================================== */

    function removerDaFila(id) {
        const cliente = fila.find(item =>
            item.id === id
        );

        if (
            !cliente ||
            cliente.status !== "Aguardando"
        ) {
            return;
        }

        const confirmado = confirm(
            "Deseja remover " +
            cliente.nome +
            " da fila?\n\n" +
            "O cliente ficará registrado como desistente."
        );

        if (!confirmado) {
            return;
        }

        void executarOperacao(async () => {
            await alterarCliente(
                cliente,
                {
                    status: "Desistiu",
                    desistiu_em:
                        new Date().toISOString()
                }
            );

            alert(
                "Desistência registrada."
            );
        });
    }

    /* ======================================
       17. FORMA DE PAGAMENTO
    ====================================== */

    function atualizarCampoFormaPagamento() {
        const pago =
            el("pagamentoSituacao").value ===
            "Pago";

        el("grupoFormaPagamento").hidden =
            !pago;

        el("pagamentoForma").required =
            pago;

        if (!pago) {
            el("pagamentoForma").value = "";
        }
    }

    /* ======================================
       18. ABRIR FINALIZAÇÃO
    ====================================== */

    function abrirPagamento(id) {
        const cliente = fila.find(item =>
            item.id === id
        );

        if (
            !cliente ||
            cliente.status !== "Em atendimento"
        ) {
            alert(
                "Este cliente não está em atendimento."
            );

            return;
        }

        clienteEmFinalizacao = id;

        el("pagamentoCliente").textContent =
            "Cliente: " + cliente.nome;

        el("pagamentoServico").textContent =
            "Serviço: " + cliente.servico;

        el("pagamentoValor").textContent =
            formatarMoeda(cliente.preco);

        el("formPagamento").reset();

        atualizarCampoFormaPagamento();

        el("modalPagamento").hidden = false;
    }

    function fecharPagamento() {
        el("modalPagamento").hidden = true;

        clienteEmFinalizacao = null;
    }

    /* ======================================
       19. CONFIRMAR FINALIZAÇÃO
    ====================================== */

    function confirmarPagamento(evento) {
        evento.preventDefault();

        void executarOperacao(async () => {
            const cliente = fila.find(item =>
                item.id === clienteEmFinalizacao
            );

            if (
                !cliente ||
                cliente.status !== "Em atendimento"
            ) {
                throw new Error(
                    "Atendimento não encontrado."
                );
            }

            const situacao =
                el("pagamentoSituacao").value;

            const forma =
                el("pagamentoForma").value;

            if (
                !["Pago", "Pendente"].includes(
                    situacao
                )
            ) {
                throw new Error(
                    "Situação de pagamento inválida."
                );
            }

            if (
                situacao === "Pago" &&
                ![
                    "Pix",
                    "Dinheiro",
                    "Cartão"
                ].includes(forma)
            ) {
                throw new Error(
                    "Selecione a forma de pagamento."
                );
            }

            if (!valorValido(cliente.preco)) {
                throw new Error(
                    "Valor do serviço inválido."
                );
            }

            const agora =
                new Date().toISOString();

            await alterarCliente(
                cliente,
                {
                    status: "Finalizado",
                    finalizado_em: agora,
                    pagamento: {
                        situacao,
                        forma:
                            situacao === "Pago"
                                ? forma
                                : null,
                        valor:
                            Number(cliente.preco),
                        pagoEm:
                            situacao === "Pago"
                                ? agora
                                : null
                    }
                }
            );

            fecharPagamento();

            alert(
                situacao === "Pago"
                    ? "Atendimento finalizado e pagamento registrado!"
                    : "Atendimento finalizado com pagamento pendente."
            );
        });
    }

    /* ======================================
       20. RECEBIMENTO PENDENTE
    ====================================== */

    function abrirRecebimento(id) {
        const cliente = fila.find(item =>
            item.id === id
        );

        const situacao =
            cliente?.pagamento?.situacao ||
            (
                cliente?.pagamento?.status ===
                "Recebido"
                    ? "Pago"
                    : cliente?.pagamento?.status
            );

        if (
            !cliente ||
            cliente.status !== "Finalizado" ||
            situacao === "Pago"
        ) {
            alert(
                "Este atendimento não permite novo pagamento."
            );

            return;
        }

        if (
            situacao &&
            situacao !== "Pendente"
        ) {
            alert(
                "Situação de pagamento inválida."
            );

            return;
        }

        clienteEmRecebimento = id;

        el("recebimentoCliente").textContent =
            "Cliente: " + cliente.nome;

        el("recebimentoServico").textContent =
            "Serviço: " + cliente.servico;

        el("recebimentoValor").textContent =
            formatarMoeda(
                cliente.pagamento?.valor ??
                cliente.preco
            );

        el("formRecebimento").reset();

        el("modalRecebimento").hidden = false;
    }

    function fecharRecebimento() {
        el("modalRecebimento").hidden = true;

        clienteEmRecebimento = null;
    }

    /* ======================================
       21. CONFIRMAR RECEBIMENTO
    ====================================== */

    function confirmarRecebimento(evento) {
        evento.preventDefault();

        void executarOperacao(async () => {
            const cliente = fila.find(item =>
                item.id === clienteEmRecebimento
            );

            const situacao =
                cliente?.pagamento?.situacao ||
                (
                    cliente?.pagamento?.status ===
                    "Recebido"
                        ? "Pago"
                        : cliente?.pagamento?.status
                );

            if (
                !cliente ||
                cliente.status !== "Finalizado" ||
                situacao === "Pago"
            ) {
                throw new Error(
                    "Atendimento não disponível para recebimento."
                );
            }

            if (
                situacao &&
                situacao !== "Pendente"
            ) {
                throw new Error(
                    "Situação de pagamento inválida."
                );
            }

            const forma =
                el("recebimentoForma").value;

            if (
                ![
                    "Pix",
                    "Dinheiro",
                    "Cartão"
                ].includes(forma)
            ) {
                throw new Error(
                    "Selecione uma forma de pagamento."
                );
            }

            const valor = Number(
                cliente.pagamento?.valor ??
                cliente.preco
            );

            if (!valorValido(valor)) {
                throw new Error(
                    "Valor de pagamento inválido."
                );
            }

            const agora =
                new Date().toISOString();

            await alterarCliente(
                cliente,
                {
                    pagamento: {
                        situacao: "Pago",
                        forma,
                        valor,
                        pagoEm: agora
                    }
                }
            );

            fecharRecebimento();

            alert(
                "Pagamento de " +
                formatarMoeda(valor) +
                " registrado com sucesso!"
            );
        });
    }

    /* ======================================
       22. REGISTRAR EVENTOS
    ====================================== */

    function registrarEventos() {
        controlador = new AbortController();

        const signal =
            controlador.signal;

        function ouvir(id, evento, funcao) {
            el(id).addEventListener(
                evento,
                funcao,
                { signal }
            );
        }

        ouvir(
            "btnNovoCliente",
            "click",
            abrirModal
        );

        ouvir(
            "btnFecharModal",
            "click",
            fecharModal
        );

        ouvir(
            "btnCancelarModal",
            "click",
            fecharModal
        );

        ouvir(
            "btnChamarProximo",
            "click",
            chamarProximo
        );

        ouvir(
            "formCliente",
            "submit",
            cadastrarCliente
        );

        ouvir(
            "pagamentoSituacao",
            "change",
            atualizarCampoFormaPagamento
        );

        ouvir(
            "btnFecharPagamento",
            "click",
            fecharPagamento
        );

        ouvir(
            "btnCancelarPagamento",
            "click",
            fecharPagamento
        );

        ouvir(
            "formPagamento",
            "submit",
            confirmarPagamento
        );

        ouvir(
            "btnFecharRecebimento",
            "click",
            fecharRecebimento
        );

        ouvir(
            "btnCancelarRecebimento",
            "click",
            fecharRecebimento
        );

        ouvir(
            "formRecebimento",
            "submit",
            confirmarRecebimento
        );

        ouvir(
            "pesquisaHistorico",
            "input",
            renderizarHistorico
        );

        ouvir(
            "filtroHistorico",
            "change",
            renderizarHistorico
        );
    }

    /* ======================================
       23. INICIALIZAR MÓDULO
    ====================================== */

    function iniciar() {
        // Evita reinicializar a mesma
        // instância da página.

        if (
            moduloIniciado &&
            elementos.corpoFila?.isConnected &&
            $("corpoFila") === elementos.corpoFila
        ) {
            return;
        }

        destruir();

        const ausentes = IDS.filter(
            id => !$(id)
        );

        if (ausentes.length) {
            console.warn(
                "Elementos ausentes na Fila:",
                ausentes
            );

            return;
        }

        elementos = Object.fromEntries(
            IDS.map(id => [
                id,
                $(id)
            ])
        );

        moduloIniciado = true;

        clienteEmFinalizacao = null;
        clienteEmRecebimento = null;

        registrarEventos();

        atualizarTelas();

        void carregarFilaRemota();

        console.log(
            "Oficina do Corte: " +
            "Fila inicializada e conectada ao Supabase."
        );
    }

    /* ======================================
       24. ATUALIZAR MÓDULO
    ====================================== */

    function atualizar() {
        if (
            !moduloIniciado ||
            !el("corpoFila")?.isConnected
        ) {
            return;
        }

        void carregarFilaRemota();
    }

    /* ======================================
       25. DESTRUIR MÓDULO
    ====================================== */

    function destruir() {
        ++geracao;

        moduloIniciado = false;

        controlador?.abort();
        controlador = null;

        for (const id of [
            "modalCliente",
            "modalPagamento",
            "modalRecebimento"
        ]) {
            const modal = el(id);

            if (modal) {
                modal.hidden = true;
            }
        }

        clienteEmFinalizacao = null;
        clienteEmRecebimento = null;

        elementos = {};
        fila = [];
    }

    /* ======================================
       26. API GLOBAL
    ====================================== */

    window.OficinaFila = {
        iniciar,
        atualizar,
        destruir
    };

    /* ======================================
       27. INICIALIZAÇÃO DIRETA

       Só inicializa automaticamente
       quando fila.html é aberta
       diretamente no navegador.

       Na navegação dinâmica,
       navegacao.js chama iniciar().
    ====================================== */

    function iniciarFilaDireto() {
        const paginaAtual = location.pathname
            .split("/")
            .pop();

        if (paginaAtual !== "fila.html") {
            return;
        }

        if ($("corpoFila")) {
            window.OficinaFila.iniciar();
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            iniciarFilaDireto,
            { once: true }
        );
    } else {
        iniciarFilaDireto();
    }

})();
