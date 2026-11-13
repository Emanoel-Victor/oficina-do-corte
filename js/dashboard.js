
/* ==========================================
   OFICINA DO CORTE
   DASHBOARD ADMINISTRATIVO
   SUPABASE + FILA + FINANCEIRO
========================================== */

import { supabase } from "./supabase-config.js";

const OficinaDashboard = (() => {
    "use strict";

    /* ======================================
       1. CONTROLE DO MÓDULO
    ====================================== */

    let ativo = false;
    let carregando = false;
    let atualizacaoPendente = false;

    let versao = 0;
    let removerEventos = null;
    let tabelaAtiva = null;

    const FUSO = "America/Fortaleza";

    const $ = (id) =>
        document.getElementById(id);

    /* ======================================
       2. ELEMENTOS DO DASHBOARD
    ====================================== */

    function obterElementos() {
        return {
            tabela: $("tabelaAgendamentos"),
            totalHoje: $("totalHoje"),
            totalProximos: $("totalProximos"),
            totalConcluidos: $("totalConcluidos"),
            totalFila: $("totalFila"),
            recebidoHoje: $("recebidoHoje"),
            recebidoMes: $("recebidoMes"),
            totalPendente: $("totalPendente"),
            valorHoje: $("valorHoje")
        };
    }

    function elementosValidos(elementos) {
        return Object.values(elementos).every(Boolean);
    }

    function moduloAtivo(versaoConsulta = versao) {
        return (
            ativo &&
            versaoConsulta === versao &&
            tabelaAtiva !== null &&
            tabelaAtiva.isConnected &&
            $("tabelaAgendamentos") === tabelaAtiva
        );
    }

    /* ======================================
       3. FORMATAÇÃO
    ====================================== */

    function dataLocal(data = new Date()) {
        const partes = new Intl.DateTimeFormat(
            "en-US",
            {
                timeZone: FUSO,
                year: "numeric",
                month: "2-digit",
                day: "2-digit"
            }
        ).formatToParts(data);

        const obter = (tipo) =>
            partes.find(
                parte => parte.type === tipo
            )?.value;

        return (
            obter("year") + "-" +
            obter("month") + "-" +
            obter("day")
        );
    }

    function dataHoraLocal(data = new Date()) {
        const partes = new Intl.DateTimeFormat(
            "en-US",
            {
                timeZone: FUSO,
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hourCycle: "h23"
            }
        ).formatToParts(data);

        const obter = (tipo) =>
            partes.find(
                parte => parte.type === tipo
            )?.value;

        return (
            obter("year") + "-" +
            obter("month") + "-" +
            obter("day") + " " +
            obter("hour") + ":" +
            obter("minute") + ":" +
            obter("second")
        );
    }

    function formatarData(data) {
        if (
            typeof data !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(data)
        ) {
            return "Data inválida";
        }

        const [ano, mes, dia] = data.split("-");

        return `${dia}/${mes}/${ano}`;
    }

    function formatarMoeda(valor) {
        const numero = Number(valor);

        return (
            Number.isFinite(numero)
                ? numero
                : 0
        ).toLocaleString(
            "pt-BR",
            {
                style: "currency",
                currency: "BRL"
            }
        );
    }

    function formatarHorario(horario) {
        if (!horario) {
            return "-";
        }

        return String(horario).slice(0, 5);
    }

    function normalizar(valor) {
        return String(valor ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function valorNumerico(valor) {
        if (
            valor === null ||
            valor === undefined ||
            valor === ""
        ) {
            return null;
        }

        const numero = Number(valor);

        return (
            Number.isFinite(numero) &&
            numero >= 0
        )
            ? numero
            : null;
    }

    function obterStatus(registro) {
        return registro.status || "Confirmado";
    }

    function obterDataHoraTexto(registro) {
        if (!registro.data || !registro.horario) {
            return null;
        }

        const horario = String(
            registro.horario
        ).slice(0, 8);

        const horarioCompleto =
            horario.length === 5
                ? horario + ":00"
                : horario;

        return (
            registro.data + " " +
            horarioCompleto
        );
    }

    function converterDataPagamento(valor) {
        if (!valor) {
            return null;
        }

        const data = new Date(valor);

        return Number.isNaN(data.getTime())
            ? null
            : data;
    }

    /* ======================================
       4. ELEMENTOS DA TABELA
    ====================================== */

    function adicionarCelula(linha, texto) {
        const celula =
            document.createElement("td");

        celula.textContent =
            String(texto ?? "-");

        linha.appendChild(celula);
    }

    function mostrarMensagem(tabela, mensagem) {
        tabela.replaceChildren();

        const linha =
            document.createElement("tr");

        const celula =
            document.createElement("td");

        celula.colSpan = 6;
        celula.textContent = mensagem;

        linha.appendChild(celula);
        tabela.appendChild(linha);
    }

    /* ======================================
       5. VERIFICAR AUTENTICAÇÃO
    ====================================== */

    async function verificarProprietario() {
        const {
            data,
            error
        } = await supabase.auth.getUser();

        if (error || !data?.user) {
            throw new Error(
                "Sua sessão expirou. " +
                "Faça login novamente."
            );
        }

        const {
            data: proprietario,
            error: erroProprietario
        } = await supabase
            .from("proprietarios")
            .select("user_id")
            .eq("user_id", data.user.id)
            .maybeSingle();

        if (erroProprietario) {
            throw erroProprietario;
        }

        if (!proprietario) {
            throw new Error(
                "Usuário sem permissão administrativa."
            );
        }

        return data.user;
    }

    /* ======================================
       6. CONSULTAR TABELAS DO SUPABASE
    ====================================== */

    async function consultarTabela(
        tabela,
        campos,
        versaoConsulta
    ) {
        const todos = [];

        const tamanhoPagina = 1000;
        let inicio = 0;

        while (moduloAtivo(versaoConsulta)) {
            const {
                data,
                error
            } = await supabase
                .from(tabela)
                .select(campos)
                .order("criado_em", {
                    ascending: true
                })
                .order("id", {
                    ascending: true
                })
                .range(
                    inicio,
                    inicio + tamanhoPagina - 1
                );

            if (error) {
                throw new Error(
                    `Erro ao consultar ${tabela}: ` +
                    error.message
                );
            }

            if (!moduloAtivo(versaoConsulta)) {
                return null;
            }

            const pagina = data || [];

            todos.push(...pagina);

            if (pagina.length < tamanhoPagina) {
                break;
            }

            inicio += tamanhoPagina;
        }

        return moduloAtivo(versaoConsulta)
            ? todos
            : null;
    }

    async function buscarDados(versaoConsulta) {
        await verificarProprietario();

        if (!moduloAtivo(versaoConsulta)) {
            return null;
        }

        const [
            agendamentos,
            fila
        ] = await Promise.all([
            consultarTabela(
                "agendamentos",
                "id,cliente,servico,preco," +
                "data,horario,status,pagamento",
                versaoConsulta
            ),

            consultarTabela(
                "fila_espera",
                "id,nome,servico,preco," +
                "status,pagamento",
                versaoConsulta
            )
        ]);

        if (
            !moduloAtivo(versaoConsulta) ||
            !agendamentos ||
            !fila
        ) {
            return null;
        }

        return {
            agendamentos,
            fila
        };
    }

    /* ======================================
       7. STATUS DOS PAGAMENTOS
    ====================================== */

    function statusPagamento(pagamento) {
        const status =
            normalizar(pagamento?.status);

        const situacao =
            normalizar(pagamento?.situacao);

        if (
            status === "recebido" ||
            status === "pago" ||
            situacao === "recebido" ||
            situacao === "pago"
        ) {
            return "Recebido";
        }

        if (
            status === "pendente" ||
            situacao === "pendente"
        ) {
            return "Pendente";
        }

        return null;
    }

    /* ======================================
       8. PROCESSAR PAGAMENTOS
    ====================================== */

    function extrairPagamentos(
        agendamentos,
        fila
    ) {
        const recebidos = [];
        const pendentes = [];

        const identificadores = new Set();

        function processar(item, origem) {
            if (!item?.id) {
                return;
            }

            const statusAtendimento =
                normalizar(item.status);

            if (
                origem === "agendamento" &&
                statusAtendimento !== "concluido"
            ) {
                return;
            }

            if (
                origem === "fila" &&
                statusAtendimento !== "finalizado"
            ) {
                return;
            }

            const chave =
                origem + ":" + item.id;

            if (identificadores.has(chave)) {
                return;
            }

            identificadores.add(chave);

            const pagamento =
                item.pagamento || {};

            const situacao =
                statusPagamento(pagamento);

            if (!situacao) {
                return;
            }

            let valor;

            if (situacao === "Recebido") {
                if (origem === "fila") {
                    valor =
                        pagamento.valorRecebido ??
                        pagamento.valor ??
                        item.preco;
                } else {
                    valor =
                        pagamento.valorRecebido ??
                        item.preco;
                }
            } else {
                valor = item.preco;
            }

            const numero =
                valorNumerico(valor);

            if (numero === null) {
                return;
            }

            const registro = {
                id: chave,
                valor: numero,
                pagoEm:
                    pagamento.pagoEm ||
                    pagamento.recebidoEm ||
                    null
            };

            if (situacao === "Recebido") {
                recebidos.push(registro);
            } else {
                pendentes.push(registro);
            }
        }

        for (const item of agendamentos) {
            processar(item, "agendamento");
        }

        for (const item of fila) {
            processar(item, "fila");
        }

        return {
            recebidos,
            pendentes
        };
    }

    /* ======================================
       9. CALCULAR INDICADORES
    ====================================== */

    function calcularIndicadores(
        agendamentos,
        fila
    ) {
        const hoje = dataLocal();
        const mesAtual = hoje.slice(0, 7);
        const agora = dataHoraLocal();

        // Agendamentos confirmados

        const confirmados =
            agendamentos.filter(
                item =>
                    normalizar(item.status) ===
                    "confirmado"
            );

        // Agendamentos confirmados hoje

        const agendamentosHoje =
            confirmados.filter(
                item => item.data === hoje
            );

        // Próximos agendamentos

        const proximos =
            confirmados.filter(item => {
                const dataHora =
                    obterDataHoraTexto(item);

                return (
                    dataHora !== null &&
                    dataHora >= agora
                );
            });

        proximos.sort((a, b) => {
            const dataA =
                obterDataHoraTexto(a) || "";

            const dataB =
                obterDataHoraTexto(b) || "";

            return dataA.localeCompare(dataB);
        });

        // Atendimentos concluídos

        const concluidosAgenda =
            agendamentos.filter(
                item =>
                    normalizar(item.status) ===
                    "concluido"
            );

        const concluidosFila =
            fila.filter(
                item =>
                    normalizar(item.status) ===
                    "finalizado"
            );

        // Clientes aguardando

        const aguardando =
            fila.filter(
                item =>
                    normalizar(item.status) ===
                    "aguardando"
            );

        // Valor reservado para hoje

        const valorAgendadoHoje =
            agendamentosHoje.reduce(
                (total, item) => {
                    const preco =
                        valorNumerico(item.preco) ?? 0;

                    return total + preco;
                },
                0
            );

        // Pagamentos

        const {
            recebidos,
            pendentes
        } = extrairPagamentos(
            agendamentos,
            fila
        );

        // Recebidos hoje

        const recebidosHoje =
            recebidos.filter(item => {
                const data =
                    converterDataPagamento(
                        item.pagoEm
                    );

                return (
                    data !== null &&
                    dataLocal(data) === hoje
                );
            });

        // Recebidos no mês

        const recebidosMes =
            recebidos.filter(item => {
                const data =
                    converterDataPagamento(
                        item.pagoEm
                    );

                return (
                    data !== null &&
                    dataLocal(data).slice(0, 7) ===
                    mesAtual
                );
            });

        // Somar valores

        const somarValores = (lista) =>
            lista.reduce(
                (total, item) =>
                    total + item.valor,
                0
            );

        return {
            totalHoje:
                agendamentosHoje.length,

            totalProximos:
                proximos.length,

            totalConcluidos:
                concluidosAgenda.length +
                concluidosFila.length,

            totalFila:
                aguardando.length,

            valorHoje:
                valorAgendadoHoje,

            recebidoHoje:
                somarValores(recebidosHoje),

            recebidoMes:
                somarValores(recebidosMes),

            totalPendente:
                somarValores(pendentes),

            proximos
        };
    }

    /* ======================================
       10. RENDERIZAR INDICADORES
    ====================================== */

    function renderizarIndicadores(
        elementos,
        indicadores
    ) {
        elementos.totalHoje.textContent =
            indicadores.totalHoje;

        elementos.totalProximos.textContent =
            indicadores.totalProximos;

        elementos.totalConcluidos.textContent =
            indicadores.totalConcluidos;

        elementos.totalFila.textContent =
            indicadores.totalFila;

        elementos.valorHoje.textContent =
            formatarMoeda(
                indicadores.valorHoje
            );

        elementos.recebidoHoje.textContent =
            formatarMoeda(
                indicadores.recebidoHoje
            );

        elementos.recebidoMes.textContent =
            formatarMoeda(
                indicadores.recebidoMes
            );

        elementos.totalPendente.textContent =
            formatarMoeda(
                indicadores.totalPendente
            );
    }

    /* ======================================
       11. RENDERIZAR TABELA
    ====================================== */

    function renderizarTabela(
        tabela,
        proximos
    ) {
        tabela.replaceChildren();

        if (proximos.length === 0) {
            mostrarMensagem(
                tabela,
                "Nenhum agendamento futuro encontrado."
            );

            return;
        }

        const fragmento =
            document.createDocumentFragment();

        for (const item of proximos) {
            const linha =
                document.createElement("tr");

            adicionarCelula(
                linha,
                item.cliente || "Não informado"
            );

            adicionarCelula(
                linha,
                item.servico || "Não informado"
            );

            adicionarCelula(
                linha,
                formatarData(item.data)
            );

            adicionarCelula(
                linha,
                formatarHorario(item.horario)
            );

            adicionarCelula(
                linha,
                formatarMoeda(item.preco)
            );

            adicionarCelula(
                linha,
                obterStatus(item)
            );

            fragmento.appendChild(linha);
        }

        tabela.appendChild(fragmento);
    }

    /* ======================================
       12. ATUALIZAR DASHBOARD
    ====================================== */

    async function atualizarDashboard() {
        if (!ativo) {
            return;
        }

        if (carregando) {
            atualizacaoPendente = true;
            return;
        }

        const elementos = obterElementos();

        if (!elementosValidos(elementos)) {
            console.warn(
                "Elementos do Dashboard " +
                "não encontrados."
            );

            return;
        }

        const versaoConsulta = versao;

        if (!moduloAtivo(versaoConsulta)) {
            return;
        }

        carregando = true;

        try {
            mostrarMensagem(
                elementos.tabela,
                "Atualizando informações..."
            );

            const dados =
                await buscarDados(
                    versaoConsulta
                );

            if (
                !dados ||
                !moduloAtivo(versaoConsulta)
            ) {
                return;
            }

            const indicadores =
                calcularIndicadores(
                    dados.agendamentos,
                    dados.fila
                );

            renderizarIndicadores(
                elementos,
                indicadores
            );

            renderizarTabela(
                elementos.tabela,
                indicadores.proximos
            );

            console.log(
                "Dashboard atualizado:",
                dados.agendamentos.length,
                "agendamentos e",
                dados.fila.length,
                "registros da fila."
            );

        } catch (erro) {
            console.error(
                "Erro ao atualizar Dashboard:",
                erro
            );

            if (moduloAtivo(versaoConsulta)) {
                mostrarMensagem(
                    elementos.tabela,
                    "Não foi possível atualizar " +
                    "os dados. Verifique o " +
                    "console e tente novamente."
                );
            }

        } finally {
            carregando = false;

            if (
                atualizacaoPendente &&
                moduloAtivo(versaoConsulta)
            ) {
                atualizacaoPendente = false;

                void atualizarDashboard();
            } else {
                atualizacaoPendente = false;
            }
        }
    }

    /* ======================================
       13. INICIALIZAR DASHBOARD
    ====================================== */

    function iniciarDashboard() {
        if (
            ativo &&
            moduloAtivo()
        ) {
            return;
        }

        destruirDashboard();

        const elementos = obterElementos();

        if (!elementosValidos(elementos)) {
            console.warn(
                "Não foi possível iniciar " +
                "o Dashboard: elementos ausentes."
            );

            return;
        }

        ativo = true;
        tabelaAtiva = elementos.tabela;

        const aoFocar = () => {
            if (ativo) {
                void atualizarDashboard();
            }
        };

        const aoVisibilidade = () => {
            if (
                ativo &&
                !document.hidden
            ) {
                void atualizarDashboard();
            }
        };

        window.addEventListener(
            "focus",
            aoFocar
        );

        document.addEventListener(
            "visibilitychange",
            aoVisibilidade
        );

        removerEventos = () => {
            window.removeEventListener(
                "focus",
                aoFocar
            );

            document.removeEventListener(
                "visibilitychange",
                aoVisibilidade
            );
        };

        void atualizarDashboard();

        console.log(
            "Oficina do Corte: " +
            "Dashboard inicializado."
        );
    }

    /* ======================================
       14. DESTRUIR DASHBOARD
    ====================================== */

    function destruirDashboard() {
        ativo = false;
        versao++;

        tabelaAtiva = null;
        atualizacaoPendente = false;

        if (removerEventos) {
            removerEventos();
            removerEventos = null;
        }
    }

    /* ======================================
       15. API DA NAVEGAÇÃO DINÂMICA
    ====================================== */

    return {
        iniciar: iniciarDashboard,
        atualizar: atualizarDashboard,
        destruir: destruirDashboard
    };

})();

/* ==========================================
   16. DISPONIBILIZAR API GLOBAL
========================================== */

window.OficinaDashboard = OficinaDashboard;

/* ==========================================
   17. INICIALIZAÇÃO AUTOMÁTICA
========================================== */

function iniciarDashboardDireto() {
    const paginaAtual = location.pathname
        .split("/")
        .pop();

    if (paginaAtual !== "dashboard.html") {
        return;
    }

    if (
        document.getElementById(
            "tabelaAgendamentos"
        )
    ) {
        OficinaDashboard.iniciar();
    }
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        iniciarDashboardDireto,
        { once: true }
    );
} else {
    iniciarDashboardDireto();
}
