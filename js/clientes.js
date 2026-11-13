
/* ==========================================
   OFICINA DO CORTE
   CLIENTES - INTEGRAÇÃO SUPABASE
   COMPATÍVEL COM NAVEGAÇÃO DINÂMICA
========================================== */

(() => {
    "use strict";

    const CHAVE_AGENDAMENTOS = "agendamentosConfirmados";

    let clientes = [];
    let controladorEventos = null;
    let removerEventosGlobais = null;
    let geracaoAtual = 0;
    let supabasePromise = null;

    // ======================================
    // 1. CONEXÃO COM SUPABASE
    // ======================================

    function obterSupabase() {
        if (!supabasePromise) {
            supabasePromise = import("./supabase-config.js")
                .then(modulo => modulo.supabase)
                .catch(erro => {
                    supabasePromise = null;
                    throw erro;
                });
        }

        return supabasePromise;
    }

    // ======================================
    // 2. VERIFICAR ACESSO DO PROPRIETÁRIO
    // ======================================

    async function verificarProprietario(supabase) {
        const { data, error } = await supabase.auth.getUser();

        if (error || !data?.user) {
            throw new Error(
                "Sessão não encontrada. Faça login novamente."
            );
        }

        const { data: proprietario, error: erroProprietario } =
            await supabase
                .from("proprietarios")
                .select("user_id")
                .eq("user_id", data.user.id)
                .maybeSingle();

        if (erroProprietario) {
            throw new Error(
                "Não foi possível verificar a autorização."
            );
        }

        if (!proprietario) {
            throw new Error(
                "Acesso permitido somente ao proprietário."
            );
        }

        return data.user;
    }

    // ======================================
    // 3. BUSCAR AGENDAMENTOS NO SUPABASE
    // ======================================

    async function buscarAgendamentos() {
        const supabase = await obterSupabase();

        await verificarProprietario(supabase);

        const registros = [];
        const tamanhoPagina = 500;

        let inicio = 0;

        while (true) {
            const { data, error } = await supabase
                .from("agendamentos")
                .select(
                    "id, cliente, telefone, servico, preco, " +
                    "data, horario, duracao, status, pagamento"
                )
                .order("id", { ascending: true })
                .range(inicio, inicio + tamanhoPagina - 1);

            if (error) {
                throw new Error(
                    "Erro ao consultar agendamentos: " +
                    error.message
                );
            }

            const pagina = data || [];

            registros.push(...pagina);

            if (pagina.length < tamanhoPagina) {
                break;
            }

            inicio += tamanhoPagina;
        }

        return registros;
    }

    // ======================================
    // 4. FUNÇÕES AUXILIARES
    // ======================================

    function formatarMoeda(valor) {
        const numero = Number(valor);

        return (
            Number.isFinite(numero) ? numero : 0
        ).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        });
    }

    function formatarData(data) {
        if (
            typeof data !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(data)
        ) {
            return "-";
        }

        const [ano, mes, dia] = data.split("-");

        return `${dia}/${mes}/${ano}`;
    }

    function normalizar(texto) {
        return String(texto ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function limparTelefone(telefone) {
        return String(telefone ?? "")
            .replace(/\D/g, "");
    }

    function formatarTelefone(telefone) {
        const numero = limparTelefone(telefone);

        if (numero.length === 11) {
            return numero.replace(
                /^(\d{2})(\d{5})(\d{4})$/,
                "($1) $2-$3"
            );
        }

        if (numero.length === 10) {
            return numero.replace(
                /^(\d{2})(\d{4})(\d{4})$/,
                "($1) $2-$3"
            );
        }

        return numero || "Não informado";
    }

    function pagamentoRecebido(registro) {
        if (
            registro?.status !== "Concluído" ||
            registro.pagamento?.status !== "Recebido"
        ) {
            return 0;
        }

        const valor = Number(
            registro.pagamento.valorRecebido ??
            registro.preco
        );

        return Number.isFinite(valor) && valor > 0
            ? valor
            : 0;
    }

    function criarCelula(linha, conteudo) {
        const celula = document.createElement("td");

        celula.textContent = String(conteudo ?? "-");

        linha.appendChild(celula);

        return celula;
    }

    // ======================================
    // 5. ORGANIZAR CLIENTES
    // ======================================

    function organizarClientes(agendamentos) {
        const mapa = new Map();

        agendamentos.forEach(registro => {
            if (!registro || typeof registro !== "object") {
                return;
            }

            const nome = String(
                registro.cliente || ""
            ).trim();

            const telefone = limparTelefone(
                registro.telefone
            );

            if (!nome && !telefone) {
                return;
            }

            const chave = telefone
                ? `telefone:${telefone}`
                : `nome:${normalizar(nome)}`;

            if (!mapa.has(chave)) {
                mapa.set(chave, {
                    id: chave,
                    nome: nome || "Cliente sem nome",
                    telefone,
                    agendamentos: [],
                    concluidos: 0,
                    totalRecebido: 0
                });
            }

            const cliente = mapa.get(chave);

            cliente.agendamentos.push(registro);

            if (registro.status === "Concluído") {
                cliente.concluidos++;
            }

            cliente.totalRecebido +=
                pagamentoRecebido(registro);
        });

        return Array.from(mapa.values())
            .sort((a, b) =>
                a.nome.localeCompare(b.nome, "pt-BR")
            );
    }

    // ======================================
    // 6. INDICADORES
    // ======================================

    function atualizarIndicadores() {
        const totalClientes =
            document.getElementById("totalClientes");

        const totalAtendimentos =
            document.getElementById("totalAtendimentos");

        const totalReceita =
            document.getElementById("totalReceita");

        if (
            !totalClientes ||
            !totalAtendimentos ||
            !totalReceita
        ) {
            return;
        }

        totalClientes.textContent = clientes.length;

        const concluidos = clientes.reduce(
            (soma, cliente) => soma + cliente.concluidos,
            0
        );

        const receita = clientes.reduce(
            (soma, cliente) => soma + cliente.totalRecebido,
            0
        );

        totalAtendimentos.textContent = concluidos;
        totalReceita.textContent = formatarMoeda(receita);
    }

    // ======================================
    // 7. HISTÓRICO INDIVIDUAL
    // ======================================

    function abrirHistorico(idCliente) {
        const modal =
            document.getElementById("modalHistorico");

        const titulo =
            document.getElementById("tituloHistorico");

        const telefone =
            document.getElementById("telefoneHistorico");

        const lista =
            document.getElementById("listaHistorico");

        if (!modal || !titulo || !telefone || !lista) {
            return;
        }

        const cliente = clientes.find(
            item => item.id === idCliente
        );

        if (!cliente) {
            alert("Cliente não encontrado.");
            return;
        }

        titulo.textContent = cliente.nome;

        telefone.textContent =
            "Telefone: " + formatarTelefone(cliente.telefone);

        lista.replaceChildren();

        const registros = [...cliente.agendamentos]
            .sort((a, b) => {
                const dataA =
                    `${a.data || ""}T${a.horario || ""}`;

                const dataB =
                    `${b.data || ""}T${b.horario || ""}`;

                return dataB.localeCompare(dataA);
            });

        registros.forEach(registro => {
            const item = document.createElement("article");
            item.className = "item-historico";

            const servico = document.createElement("strong");
            servico.textContent =
                registro.servico || "Serviço não informado";

            const detalhes = document.createElement("p");
            detalhes.textContent =
                `${formatarData(registro.data)} às ` +
                `${String(registro.horario || "-").slice(0, 5)} | ` +
                formatarMoeda(registro.preco);

            const status = document.createElement("p");
            status.textContent =
                "Status: " + (registro.status || "Confirmado");

            const pagamento = document.createElement("p");
            pagamento.textContent =
                "Pagamento: " +
                (registro.pagamento?.status || "Pendente");

            const recebido = document.createElement("p");
            recebido.textContent =
                "Valor recebido: " +
                formatarMoeda(pagamentoRecebido(registro));

            item.append(
                servico,
                detalhes,
                status,
                pagamento,
                recebido
            );

            lista.appendChild(item);
        });

        if (!modal.open) {
            modal.showModal();
        }
    }

    // ======================================
    // 8. TABELA DE CLIENTES
    // ======================================

    function renderizarClientes() {
        const tabela =
            document.getElementById("tabelaClientes");

        const pesquisa =
            document.getElementById("pesquisaClientes");

        const mensagem =
            document.getElementById("mensagemVazia");

        if (!tabela || !pesquisa || !mensagem) {
            return;
        }

        const termo = normalizar(pesquisa.value);
        const numeros = limparTelefone(pesquisa.value);

        const filtrados = clientes.filter(cliente => {
            const correspondeNome =
                normalizar(cliente.nome).includes(termo);

            const correspondeTelefone =
                numeros.length > 0 &&
                cliente.telefone.includes(numeros);

            return correspondeNome || correspondeTelefone;
        });

        tabela.replaceChildren();

        mensagem.hidden = filtrados.length > 0;
        mensagem.textContent = "Nenhum cliente encontrado.";

        filtrados.forEach(cliente => {
            const linha = document.createElement("tr");

            criarCelula(linha, cliente.nome);
            criarCelula(
                linha,
                formatarTelefone(cliente.telefone)
            );
            criarCelula(
                linha,
                cliente.agendamentos.length
            );
            criarCelula(linha, cliente.concluidos);
            criarCelula(
                linha,
                formatarMoeda(cliente.totalRecebido)
            );

            const celulaAcoes =
                document.createElement("td");

            const botao =
                document.createElement("button");

            botao.type = "button";
            botao.className = "botao-historico";
            botao.textContent = "Ver histórico";

            botao.addEventListener("click", () => {
                abrirHistorico(cliente.id);
            });

            celulaAcoes.appendChild(botao);
            linha.appendChild(celulaAcoes);

            tabela.appendChild(linha);
        });
    }

    // ======================================
    // 9. ATUALIZAR CLIENTES
    // ======================================

    async function atualizarClientes() {
        const tabela =
            document.getElementById("tabelaClientes");

        const mensagem =
            document.getElementById("mensagemVazia");

        if (!tabela || !mensagem) {
            return;
        }

        const geracao = ++geracaoAtual;

        mensagem.hidden = true;

        try {
            const agendamentos = await buscarAgendamentos();

            // Evita atualizar uma tela que já foi desmontada.
            if (
                geracao !== geracaoAtual ||
                document.getElementById("tabelaClientes") !== tabela
            ) {
                return;
            }

            clientes = organizarClientes(agendamentos);

            atualizarIndicadores();
            renderizarClientes();

            console.log(
                "Clientes carregados do Supabase:",
                clientes.length
            );

        } catch (erro) {
            if (geracao !== geracaoAtual) {
                return;
            }

            console.error(
                "Erro ao carregar clientes:",
                erro
            );

            clientes = [];
            atualizarIndicadores();

            tabela.replaceChildren();

            mensagem.hidden = false;
            mensagem.textContent =
                "Não foi possível carregar os clientes. " +
                erro.message;
        }
    }

    // ======================================
    // 10. INICIAR MÓDULO
    // ======================================

    function iniciarClientes() {
        destruirClientes();

        const pesquisa =
            document.getElementById("pesquisaClientes");

        const fechar =
            document.getElementById("fecharHistorico");

        const modal =
            document.getElementById("modalHistorico");

        const tabela =
            document.getElementById("tabelaClientes");

        if (!pesquisa || !fechar || !modal || !tabela) {
            return;
        }

        controladorEventos = new AbortController();

        pesquisa.addEventListener(
            "input",
            renderizarClientes,
            { signal: controladorEventos.signal }
        );

        fechar.addEventListener(
            "click",
            () => modal.close(),
            { signal: controladorEventos.signal }
        );

        const aoFocar = () => {
            if (document.getElementById("tabelaClientes")) {
                atualizarClientes();
            }
        };

        const aoAlterarStorage = evento => {
            // Mantido para compatibilidade com o painel.
            // Os dados oficiais são consultados no Supabase.
            if (
                evento.key === CHAVE_AGENDAMENTOS &&
                document.getElementById("tabelaClientes")
            ) {
                atualizarClientes();
            }
        };

        window.addEventListener("focus", aoFocar);
        window.addEventListener("storage", aoAlterarStorage);

        removerEventosGlobais = () => {
            window.removeEventListener("focus", aoFocar);
            window.removeEventListener(
                "storage",
                aoAlterarStorage
            );
        };

        tabela.replaceChildren();

        const linha = document.createElement("tr");
        const celula = document.createElement("td");

        celula.colSpan = 6;
        celula.textContent =
            "Consultando clientes no Supabase...";

        linha.appendChild(celula);
        tabela.appendChild(linha);

        atualizarClientes();
    }

    // ======================================
    // 11. ENCERRAR MÓDULO
    // ======================================

    function destruirClientes() {
        geracaoAtual++;

        if (controladorEventos) {
            controladorEventos.abort();
            controladorEventos = null;
        }

        if (removerEventosGlobais) {
            removerEventosGlobais();
            removerEventosGlobais = null;
        }

        const modal =
            document.getElementById("modalHistorico");

        if (modal?.open) {
            modal.close();
        }

        clientes = [];
    }

    // ======================================
    // 12. API PARA NAVEGAÇÃO DINÂMICA
    // ======================================

    window.OficinaClientes = {
        iniciar: iniciarClientes,
        atualizar: atualizarClientes,
        destruir: destruirClientes
    };

    // Inicialização normal da página.
    if (document.getElementById("tabelaClientes")) {
        iniciarClientes();
    }

})();
