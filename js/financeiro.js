
import { supabase } from "./supabase-config.js";

(() => {
    "use strict";

    // =====================================
    // ELEMENTOS DO FINANCEIRO
    // =====================================

    const CAMPOS = [
        "recebidoHoje",
        "recebidoMes",
        "totalRecebido",
        "totalPendente",
        "quantidadePendentes",
        "totalPix",
        "totalDinheiro",
        "totalCartao",
        "corpoFinanceiro",
        "financeiroVazio",
        "totalRegistros",
        "totalFiltrado",
        "pesquisaFinanceiro",
        "filtroPeriodo",
        "filtroForma",
        "periodoPersonalizado",
        "dataInicio",
        "dataFim",
        "financeiroAviso",
        "btnAtualizar"
    ];

    let elementos = {};
    let pagamentos = [];
    let pendentes = [];
    let ativo = false;
    let geracao = 0;
    let carregando = false;
    let controlador = null;
    let temporizador = null;

    const $ = id => document.getElementById(id);

    function texto(id, valor) {
        if (elementos[id]) {
            elementos[id].textContent = String(valor);
        }
    }

    // =====================================
    // FORMATAÇÃO DE VALORES E DATAS
    // =====================================

    function moeda(valor) {
        const numero = Number(valor);

        return (
            Number.isFinite(numero) ? numero : 0
        ).toLocaleString("pt-BR", {
            style: "currency",
            currency: "BRL"
        });
    }

    // Fuso horário da barbearia: Natal/RN.
    function dataLocal(data) {
        return new Intl.DateTimeFormat("en-CA", {
            timeZone: "America/Fortaleza",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }).format(data);
    }

    function dataValida(valor) {
        if (!valor) return null;

        const data = new Date(valor);

        return Number.isNaN(data.getTime())
            ? null
            : data;
    }

    function formatarDataHora(valor) {
        const data = dataValida(valor);

        if (!data) {
            return "Data não informada";
        }

        return data.toLocaleString("pt-BR", {
            timeZone: "America/Fortaleza",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit"
        });
    }

    function normalizar(valor) {
        return String(valor ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    // =====================================
    // FORMAS DE PAGAMENTO
    // =====================================

    function normalizarForma(valor) {
        const forma = normalizar(valor);

        if (forma === "pix") {
            return "Pix";
        }

        if (forma === "dinheiro") {
            return "Dinheiro";
        }

        if ([
            "cartao",
            "cartao de debito",
            "cartao de credito"
        ].includes(forma)) {
            return "Cartão";
        }

        return null;
    }

    function detalharForma(valor) {
        const forma = normalizar(valor);

        if (forma === "cartao de debito") {
            return "Cartão de débito";
        }

        if (forma === "cartao de credito") {
            return "Cartão de crédito";
        }

        return normalizarForma(valor) || "Não informado";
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

    function somar(lista) {
        return lista.reduce(
            (total, item) => total + item.valor,
            0
        );
    }

    // =====================================
    // STATUS DOS PAGAMENTOS
    // =====================================

    function statusPagamento(pagamento) {
        const status = normalizar(pagamento?.status);
        const situacao = normalizar(pagamento?.situacao);

        if (
            status === "recebido" ||
            status === "pago" ||
            situacao === "pago" ||
            situacao === "recebido"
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

    function classificar(
        registro,
        status,
        recebidos,
        naoRecebidos
    ) {
        if (!valorValido(registro.valor)) {
            return;
        }

        registro.valor = Number(registro.valor);

        if (status === "Recebido") {
            recebidos.push(registro);
        } else if (status === "Pendente") {
            naoRecebidos.push(registro);
        }
    }

    // =====================================
    // FILA DE ESPERA DO SUPABASE
    // =====================================

    function carregarFila(lista) {
        const recebidos = [];
        const naoRecebidos = [];
        const ids = new Set();

        for (const cliente of lista) {
            if (
                !cliente ||
                normalizar(cliente.status) !== "finalizado" ||
                cliente.id == null
            ) {
                continue;
            }

            const id = String(cliente.id);

            if (ids.has(id)) {
                continue;
            }

            ids.add(id);

            const pagamento = cliente.pagamento || {};
            const status = statusPagamento(pagamento);

            const registro = {
                id: "fila:" + id,

                cliente:
                    cliente.nome || "Não informado",

                servico:
                    cliente.servico || "Não informado",

                origem: "Fila de espera",

                forma:
                    normalizarForma(pagamento.forma),

                formaDetalhada:
                    detalharForma(pagamento.forma),

                valor:
                    status === "Recebido"
                        ? (
                            pagamento.valorRecebido ??
                            pagamento.valor ??
                            cliente.preco
                        )
                        : cliente.preco,

                pagoEm:
                    pagamento.pagoEm ||
                    pagamento.recebidoEm ||
                    null
            };

            classificar(
                registro,
                status,
                recebidos,
                naoRecebidos
            );
        }

        return {
            recebidos,
            naoRecebidos
        };
    }

    // =====================================
    // AGENDAMENTOS DO SUPABASE
    // =====================================

    function carregarAgendamentos(lista) {
        const recebidos = [];
        const naoRecebidos = [];
        const ids = new Set();

        for (const item of lista) {
            if (
                !item ||
                normalizar(item.status) !== "concluido" ||
                item.id == null
            ) {
                continue;
            }

            const id = String(item.id);

            if (ids.has(id)) {
                continue;
            }

            ids.add(id);

            const pagamento = item.pagamento || {};
            const status = statusPagamento(pagamento);

            const registro = {
                id: "agendamento:" + id,

                cliente:
                    item.cliente || "Não informado",

                servico:
                    item.servico || "Não informado",

                origem: "Agendamento",

                forma:
                    normalizarForma(pagamento.forma),

                formaDetalhada:
                    detalharForma(pagamento.forma),

                valor:
                    status === "Recebido"
                        ? (
                            pagamento.valorRecebido ??
                            item.preco
                        )
                        : item.preco,

                pagoEm:
                    pagamento.recebidoEm ||
                    pagamento.pagoEm ||
                    null
            };

            classificar(
                registro,
                status,
                recebidos,
                naoRecebidos
            );
        }

        return {
            recebidos,
            naoRecebidos
        };
    }

    // =====================================
    // UNIFICAR DADOS FINANCEIROS
    // =====================================

    function unirDados(fila, agenda) {
        const idsRecebidos = new Set();

        pagamentos = [
            ...fila.recebidos,
            ...agenda.recebidos
        ].filter(item => {
            if (idsRecebidos.has(item.id)) {
                return false;
            }

            idsRecebidos.add(item.id);

            return true;
        });

        const idsPendentes = new Set();

        pendentes = [
            ...fila.naoRecebidos,
            ...agenda.naoRecebidos
        ].filter(item => {
            if (
                idsRecebidos.has(item.id) ||
                idsPendentes.has(item.id)
            ) {
                return false;
            }

            idsPendentes.add(item.id);

            return true;
        });
    }

    // =====================================
    // INDICADORES FINANCEIROS
    // =====================================

    function atualizarIndicadores() {
        const hoje = dataLocal(new Date());
        const mes = hoje.slice(0, 7);

        const recebidosHoje = pagamentos.filter(item => {
            const data = dataValida(item.pagoEm);

            return (
                data &&
                dataLocal(data) === hoje
            );
        });

        const recebidosMes = pagamentos.filter(item => {
            const data = dataValida(item.pagoEm);

            return (
                data &&
                dataLocal(data).slice(0, 7) === mes
            );
        });

        texto(
            "recebidoHoje",
            moeda(somar(recebidosHoje))
        );

        texto(
            "recebidoMes",
            moeda(somar(recebidosMes))
        );

        texto(
            "totalRecebido",
            moeda(somar(pagamentos))
        );

        texto(
            "totalPendente",
            moeda(somar(pendentes))
        );

        texto(
            "quantidadePendentes",
            pendentes.length +
            (
                pendentes.length === 1
                    ? " pagamento pendente"
                    : " pagamentos pendentes"
            )
        );

        texto(
            "totalPix",
            moeda(somar(
                pagamentos.filter(
                    item => item.forma === "Pix"
                )
            ))
        );

        texto(
            "totalDinheiro",
            moeda(somar(
                pagamentos.filter(
                    item => item.forma === "Dinheiro"
                )
            ))
        );

        texto(
            "totalCartao",
            moeda(somar(
                pagamentos.filter(
                    item => item.forma === "Cartão"
                )
            ))
        );
    }

    // =====================================
    // FILTROS DO FINANCEIRO
    // =====================================

    function filtrarPagamentos() {
        const pesquisa = normalizar(
            elementos.pesquisaFinanceiro?.value
        );

        const periodo =
            elementos.filtroPeriodo?.value || "todos";

        const forma =
            elementos.filtroForma?.value || "todas";

        const hoje = dataLocal(new Date());
        const mes = hoje.slice(0, 7);

        return pagamentos
            .filter(item => {
                const correspondePesquisa = [
                    item.cliente,
                    item.servico,
                    item.origem
                ].some(valor =>
                    normalizar(valor).includes(pesquisa)
                );

                const correspondeForma =
                    forma === "todas" ||
                    normalizar(item.forma) ===
                    normalizar(forma);

                const dataPagamento = dataValida(
                    item.pagoEm
                );

                const data = dataPagamento
                    ? dataLocal(dataPagamento)
                    : null;

                let correspondePeriodo = true;

                if (periodo === "hoje") {
                    correspondePeriodo = data === hoje;

                } else if (periodo === "mes") {
                    correspondePeriodo =
                        data?.slice(0, 7) === mes;

                } else if (periodo === "personalizado") {
                    const inicio =
                        elementos.dataInicio?.value;

                    const fim =
                        elementos.dataFim?.value;

                    correspondePeriodo =
                        !!data &&
                        (!inicio || data >= inicio) &&
                        (!fim || data <= fim);
                }

                return (
                    correspondePesquisa &&
                    correspondeForma &&
                    correspondePeriodo
                );
            })
            .sort((a, b) => {
                return (
                    (dataValida(b.pagoEm)?.getTime() || 0) -
                    (dataValida(a.pagoEm)?.getTime() || 0)
                );
            });
    }

    // =====================================
    // HISTÓRICO FINANCEIRO
    // =====================================

    function renderizarHistorico() {
        const corpo = elementos.corpoFinanceiro;

        if (!corpo || !ativo) {
            return;
        }

        corpo.replaceChildren();

        const registros = filtrarPagamentos();

        texto(
            "totalRegistros",
            registros.length +
            (
                registros.length === 1
                    ? " registro"
                    : " registros"
            )
        );

        if (elementos.financeiroVazio) {
            elementos.financeiroVazio.hidden =
                registros.length > 0;
        }

        for (const item of registros) {
            const linha = document.createElement("tr");

            const valores = [
                formatarDataHora(item.pagoEm),
                item.cliente,
                item.servico,
                item.origem,
                item.formaDetalhada,
                moeda(item.valor)
            ];

            for (const valor of valores) {
                const celula = document.createElement("td");

                celula.textContent = String(valor);

                linha.appendChild(celula);
            }

            const celulaStatus = document.createElement("td");
            const etiqueta = document.createElement("span");

            etiqueta.className = "financeiro-status";
            etiqueta.textContent = "Recebido";

            celulaStatus.appendChild(etiqueta);
            linha.appendChild(celulaStatus);

            corpo.appendChild(linha);
        }

        texto(
            "totalFiltrado",
            moeda(somar(registros))
        );
    }

    // =====================================
    // CONSULTA PAGINADA AO SUPABASE
    // =====================================

    async function consultarTabela(tabela, campos) {
        const lista = [];
        const tamanhoPagina = 1000;

        for (
            let inicio = 0;
            ;
            inicio += tamanhoPagina
        ) {
            const { data, error } = await supabase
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
                    `Erro ao consultar ${tabela}: ${error.message}`
                );
            }

            lista.push(...(data || []));

            if (
                !data ||
                data.length < tamanhoPagina
            ) {
                break;
            }
        }

        return lista;
    }

    // =====================================
    // AUTENTICAÇÃO E CONSULTA
    // =====================================

    async function consultarSupabase() {
        const {
            data: auth,
            error: erroAuth
        } = await supabase.auth.getUser();

        if (erroAuth || !auth?.user) {
            throw new Error(
                "Sessão não autenticada. Faça login novamente."
            );
        }

        const {
            data: proprietario,
            error: erroPermissao
        } = await supabase
            .from("proprietarios")
            .select("user_id")
            .eq("user_id", auth.user.id)
            .maybeSingle();

        if (erroPermissao || !proprietario) {
            throw new Error(
                "Acesso ao financeiro não autorizado."
            );
        }

        // As políticas RLS precisam autorizar
        // a leitura dos dados pelo proprietário.

        const [agendamentos, fila] = await Promise.all([
            consultarTabela(
                "agendamentos",
                "id,cliente,servico,preco,status,pagamento"
            ),

            consultarTabela(
                "fila_espera",
                "id,nome,servico,preco,status,pagamento"
            )
        ]);

        return {
            agendamentos,
            fila
        };
    }

    // =====================================
    // ATUALIZAR FINANCEIRO
    // =====================================

    async function atualizarFinanceiro() {
        if (!ativo || carregando) {
            return false;
        }

        const minhaGeracao = geracao;

        carregando = true;

        if (elementos.btnAtualizar) {
            elementos.btnAtualizar.disabled = true;
        }

        texto(
            "financeiroAviso",
            "Consultando pagamentos no Supabase..."
        );

        try {
            const dados = await consultarSupabase();

            if (
                !ativo ||
                minhaGeracao !== geracao
            ) {
                return false;
            }

            const fila = carregarFila(dados.fila);

            const agenda = carregarAgendamentos(
                dados.agendamentos
            );

            unirDados(fila, agenda);

            atualizarIndicadores();
            renderizarHistorico();

            texto(
                "financeiroAviso",
                "Agendamentos e fila de espera consultados " +
                "no Supabase. Somente pagamentos recebidos " +
                "entram no faturamento."
            );

            return true;

        } catch (erro) {
            if (
                !ativo ||
                minhaGeracao !== geracao
            ) {
                return false;
            }

            console.error(
                "Erro no Financeiro:",
                erro
            );

            texto(
                "financeiroAviso",
                "Não foi possível atualizar os dados: " +
                erro.message +
                ". Os valores anteriores foram preservados."
            );

            return false;

        } finally {
            if (minhaGeracao === geracao) {
                carregando = false;

                if (elementos.btnAtualizar) {
                    elementos.btnAtualizar.disabled = false;
                }
            }
        }
    }

    // =====================================
    // BOTÃO ATUALIZAR DADOS
    // =====================================

    async function clicarAtualizarDados() {
        const minhaGeracao = geracao;

        const sucesso = await atualizarFinanceiro();

        if (
            !ativo ||
            minhaGeracao !== geracao ||
            !elementos.btnAtualizar
        ) {
            return;
        }

        clearTimeout(temporizador);

        elementos.btnAtualizar.textContent =
            sucesso
                ? "✓ Dados atualizados!"
                : "Erro ao atualizar";

        elementos.btnAtualizar.classList.toggle(
            "atualizado",
            sucesso
        );

        elementos.btnAtualizar.classList.toggle(
            "erro",
            !sucesso
        );

        if (sucesso) {
            texto(
                "financeiroAviso",
                "Última atualização: " +
                new Date().toLocaleTimeString("pt-BR", {
                    timeZone: "America/Fortaleza"
                }) +
                ". Agendamentos e fila de espera " +
                "consultados no Supabase."
            );
        }

        temporizador = setTimeout(() => {
            if (
                !ativo ||
                minhaGeracao !== geracao
            ) {
                return;
            }

            elementos.btnAtualizar.textContent =
                "↻ Atualizar dados";

            elementos.btnAtualizar.classList.remove(
                "atualizado",
                "erro"
            );
        }, 3000);
    }

    // =====================================
    // ENCERRAR MÓDULO
    // =====================================

    function destruirFinanceiro() {
        ativo = false;
        geracao++;

        controlador?.abort();
        controlador = null;

        clearTimeout(temporizador);
        temporizador = null;

        carregando = false;

        elementos = {};
        pagamentos = [];
        pendentes = [];
    }

    // =====================================
    // INICIAR MÓDULO
    // =====================================

    function iniciarFinanceiro() {
        destruirFinanceiro();

        elementos = Object.fromEntries(
            CAMPOS.map(id => [id, $(id)])
        );

        if (
            !elementos.corpoFinanceiro ||
            !elementos.btnAtualizar
        ) {
            return;
        }

        ativo = true;
        controlador = new AbortController();

        const signal = controlador.signal;

        function ouvir(alvo, evento, funcao) {
            alvo?.addEventListener(
                evento,
                funcao,
                { signal }
            );
        }

        ouvir(
            elementos.btnAtualizar,
            "click",
            clicarAtualizarDados
        );

        ouvir(
            elementos.pesquisaFinanceiro,
            "input",
            renderizarHistorico
        );

        ouvir(
            elementos.filtroForma,
            "change",
            renderizarHistorico
        );

        ouvir(
            elementos.filtroPeriodo,
            "change",
            () => {
                if (elementos.periodoPersonalizado) {
                    elementos.periodoPersonalizado.hidden =
                        elementos.filtroPeriodo.value !==
                        "personalizado";
                }

                renderizarHistorico();
            }
        );

        ouvir(
            elementos.dataInicio,
            "change",
            renderizarHistorico
        );

        ouvir(
            elementos.dataFim,
            "change",
            renderizarHistorico
        );

        ouvir(
            window,
            "focus",
            () => atualizarFinanceiro()
        );

        if (
            elementos.periodoPersonalizado &&
            elementos.filtroPeriodo
        ) {
            elementos.periodoPersonalizado.hidden =
                elementos.filtroPeriodo.value !==
                "personalizado";
        }

        atualizarFinanceiro();

        console.log(
            "Financeiro conectado ao Supabase " +
            "com navegação dinâmica."
        );
    }

    // =====================================
    // API DA NAVEGAÇÃO DINÂMICA
    // =====================================

    window.OficinaFinanceiro = {
        iniciar: iniciarFinanceiro,
        atualizar: atualizarFinanceiro,
        destruir: destruirFinanceiro
    };

    // Inicialização ao abrir diretamente.
    if (document.getElementById("corpoFinanceiro")) {
        iniciarFinanceiro();
    }

})();
