
/* ==========================================
   OFICINA DO CORTE
   RELATÓRIOS - SUPABASE + FILA
   NAVEGAÇÃO DINÂMICA
========================================== */

import { supabase } from "./supabase-config.js";

(() => {
    "use strict";

    const CHAVE_FILA = "filaEsperaOficinaDoCorte";

    const IDS = [
        "filtroPeriodo", "dataInicio", "dataFim",
        "grupoInicio", "grupoFim",
        "btnAtualizarRelatorios", "btnExportar",
        "indicadorRecebido", "indicadorPendente",
        "indicadorAtendimentos", "indicadorTicket",
        "valorPix", "valorDinheiro", "valorCartao",
        "totalAgendados", "totalPresenciais",
        "graficoFaturamento", "rankingServicos",
        "corpoRelatorios", "contadorRegistros",
        "relatoriosVazio", "mensagemRelatorios"
    ];

    let elementos = {};
    let controlador = null;
    let temporizador = null;
    let versao = 0;
    let carregando = false;
    let recebimentos = [];
    let pendentes = [];
    let atendimentos = [];

    const $ = id => document.getElementById(id);
    const el = id => elementos[id];

    function moeda(valor) {
        return (Number(valor) || 0).toLocaleString(
            "pt-BR",
            { style: "currency", currency: "BRL" }
        );
    }

    function normalizar(texto) {
        return String(texto ?? "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function dataValida(valor) {
        if (!valor) return null;

        const data = new Date(valor);

        return Number.isNaN(data.getTime())
            ? null
            : data;
    }

    function diaLocal(valor) {
        const data = valor instanceof Date
            ? valor
            : dataValida(valor);

        if (!data) return "";

        return [
            data.getFullYear(),
            String(data.getMonth() + 1).padStart(2, "0"),
            String(data.getDate()).padStart(2, "0")
        ].join("-");
    }

    function dataFormatada(valor) {
        const data = dataValida(valor);

        return data
            ? data.toLocaleString("pt-BR")
            : "—";
    }

    function valorValido(valor) {
        return valor !== null &&
            valor !== undefined &&
            valor !== "" &&
            Number.isFinite(Number(valor)) &&
            Number(valor) >= 0;
    }

    function formaPagamento(valor) {
        const forma = normalizar(valor);

        if (forma === "pix") return "Pix";
        if (forma === "dinheiro") return "Dinheiro";

        if (forma.includes("cartao") ||
            forma.includes("cartão")) {
            return "Cartão";
        }

        return null;
    }

    function formaDetalhada(valor) {
        return formaPagamento(valor) ||
            "Não informado";
    }

    function somar(lista) {
        return lista.reduce(
            (total, item) => total + item.valor,
            0
        );
    }

    function lerFila() {
        const texto = localStorage.getItem(CHAVE_FILA);

        if (!texto) return [];

        const dados = JSON.parse(texto);

        if (!Array.isArray(dados)) {
            throw new Error(
                "Dados inválidos na Fila de Espera."
            );
        }

        return dados;
    }

    // ======================================
    // CONSULTAR AGENDAMENTOS NO SUPABASE
    // ======================================

    async function consultarAgendamentos() {
        const todos = [];
        const tamanho = 500;
        let inicio = 0;

        while (true) {
            const { data, error } = await supabase
                .from("agendamentos")
                .select("*")
                .range(inicio, inicio + tamanho - 1);

            if (error) throw error;

            const pagina = data || [];
            todos.push(...pagina);

            if (pagina.length < tamanho) break;

            inicio += tamanho;
        }

        return todos;
    }

    // ======================================
    // INTERPRETAÇÃO DOS REGISTROS
    // ======================================

    function montarDados(fila, agendamentos) {
        const pagos = [];
        const abertos = [];
        const concluidos = [];
        const ids = new Set();

        for (const item of fila) {
            if (!item ||
                normalizar(item.status) !== "finalizado" ||
                item.id == null) {
                continue;
            }

            const id = "fila:" + item.id;

            if (ids.has(id)) continue;
            ids.add(id);

            const dataConclusao = item.finalizadoEm;

            if (dataValida(dataConclusao)) {
                concluidos.push({
                    id,
                    servico: item.servico || "Não informado",
                    origem: "Fila de espera",
                    concluidoEm: dataConclusao
                });
            }

            const pagamento = item.pagamento;

            if (!pagamento ||
                !valorValido(pagamento.valor)) {
                continue;
            }

            const registro = {
                id,
                cliente: item.nome || "Não informado",
                servico: item.servico || "Não informado",
                origem: "Fila de espera",
                valor: Number(pagamento.valor),
                forma: formaPagamento(pagamento.forma),
                formaDetalhada: formaDetalhada(
                    pagamento.forma
                ),
                pagoEm: pagamento.pagoEm,
                referenciaEm: dataConclusao
            };

            if (
                normalizar(pagamento.situacao) === "pago" &&
                registro.forma &&
                dataValida(registro.pagoEm)
            ) {
                pagos.push(registro);
            } else if (
                normalizar(pagamento.situacao) ===
                "pendente"
            ) {
                abertos.push(registro);
            }
        }

        for (const item of agendamentos) {
            if (!item || item.id == null) continue;

            const id = "agendamento:" + item.id;

            if (ids.has(id)) continue;
            ids.add(id);

            const status = normalizar(item.status);

            const concluido = [
                "concluido",
                "finalizado"
            ].includes(status);

            if (!concluido) continue;

            const dataConclusao =
                item.concluidoEm ??
                item.concluido_em ??
                item.finalizado_em ??
                null;

            const servico =
                item.servico?.nome ??
                item.servico_nome ??
                (typeof item.servico === "string"
                    ? item.servico
                    : "Não informado");

            const cliente =
                item.cliente?.nome ??
                item.cliente_nome ??
                (typeof item.cliente === "string"
                    ? item.cliente
                    : "Não informado");

            if (dataValida(dataConclusao)) {
                concluidos.push({
                    id,
                    servico,
                    origem: "Agendamento",
                    concluidoEm: dataConclusao
                });
            }

            const pagamento = item.pagamento;

            // Aceita apenas um objeto de pagamento
            // reconhecido. Não presume que todo
            // agendamento concluído foi pago.
            if (
                !pagamento ||
                typeof pagamento !== "object"
            ) {
                continue;
            }

            const statusPagamento = normalizar(
                pagamento.status ??
                pagamento.situacao
            );

            const recebido = [
                "recebido",
                "pago"
            ].includes(statusPagamento);

            const pendente = statusPagamento ===
                "pendente";

            const valor = recebido
                ? pagamento.valorRecebido ??
                  pagamento.valor_recebido
                : pagamento.valor ??
                  item.preco;

            if (!valorValido(valor)) continue;

            const forma =
                pagamento.forma ??
                pagamento.forma_pagamento;

            const registro = {
                id,
                cliente,
                servico,
                origem: "Agendamento",
                valor: Number(valor),
                forma: formaPagamento(forma),
                formaDetalhada: formaDetalhada(forma),
                pagoEm:
                    pagamento.recebidoEm ??
                    pagamento.recebido_em ??
                    null,
                referenciaEm: dataConclusao
            };

            if (
                recebido &&
                registro.forma &&
                dataValida(registro.pagoEm)
            ) {
                pagos.push(registro);
            } else if (pendente) {
                abertos.push(registro);
            }
        }

        return {
            pagos,
            abertos,
            concluidos
        };
    }

    // ======================================
    // FILTRO DE PERÍODO
    // ======================================

    function dentroPeriodo(valor) {
        const dia = diaLocal(valor);

        if (!dia) return false;

        const hoje = new Date();
        const hojeTexto = diaLocal(hoje);
        const periodo = el("filtroPeriodo").value;

        if (periodo === "todos") return true;

        if (periodo === "hoje") {
            return dia === hojeTexto;
        }

        if (periodo === "mes") {
            return dia.slice(0, 7) ===
                hojeTexto.slice(0, 7);
        }

        if (
            periodo === "7dias" ||
            periodo === "30dias"
        ) {
            const quantidade =
                periodo === "7dias" ? 7 : 30;

            const inicio = new Date(
                hoje.getFullYear(),
                hoje.getMonth(),
                hoje.getDate() - quantidade + 1
            );

            return dia >= diaLocal(inicio) &&
                dia <= hojeTexto;
        }

        if (periodo === "personalizado") {
            const inicio = el("dataInicio").value;
            const fim = el("dataFim").value;

            return (!inicio || dia >= inicio) &&
                (!fim || dia <= fim);
        }

        return true;
    }

    // ======================================
    // INDICADORES
    // ======================================

    function renderizarIndicadores(
        pagos,
        abertos,
        concluidos
    ) {
        const total = somar(pagos);

        el("indicadorRecebido").textContent =
            moeda(total);

        el("indicadorPendente").textContent =
            moeda(somar(abertos));

        el("indicadorAtendimentos").textContent =
            concluidos.length;

        el("indicadorTicket").textContent =
            moeda(
                pagos.length
                    ? total / pagos.length
                    : 0
            );

        for (const forma of [
            ["Pix", "valorPix"],
            ["Dinheiro", "valorDinheiro"],
            ["Cartão", "valorCartao"]
        ]) {
            el(forma[1]).textContent = moeda(
                somar(
                    pagos.filter(
                        item => item.forma === forma[0]
                    )
                )
            );
        }

        el("totalAgendados").textContent =
            concluidos.filter(
                item => item.origem === "Agendamento"
            ).length;

        el("totalPresenciais").textContent =
            concluidos.filter(
                item => item.origem === "Fila de espera"
            ).length;
    }

    // ======================================
    // GRÁFICO DE FATURAMENTO
    // ======================================

    function renderizarGrafico(pagos) {
        const container = el("graficoFaturamento");
        container.replaceChildren();

        if (!pagos.length) {
            const aviso = document.createElement("p");
            aviso.className = "grafico-vazio";
            aviso.textContent =
                "Nenhum recebimento neste período.";
            container.appendChild(aviso);
            return;
        }

        const agrupados = new Map();

        for (const item of pagos) {
            const dia = diaLocal(item.pagoEm);

            agrupados.set(
                dia,
                (agrupados.get(dia) || 0) + item.valor
            );
        }

        const dias = [...agrupados.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]));

        const maior = Math.max(
            1,
            ...dias.map(item => item[1])
        );

        for (const [dia, valor] of dias) {
            const coluna = document.createElement("div");
            coluna.className = "grafico-coluna";

            const valorTexto = document.createElement("span");
            valorTexto.className = "grafico-valor";
            valorTexto.textContent = moeda(valor);

            const barra = document.createElement("div");
            barra.className = "grafico-barra";
            barra.style.height =
                Math.max(3, valor / maior * 145) + "px";

            const dataTexto = document.createElement("span");
            dataTexto.className = "grafico-data";
            dataTexto.textContent =
                dia.slice(8, 10) + "/" +
                dia.slice(5, 7);

            coluna.append(
                valorTexto,
                barra,
                dataTexto
            );

            container.appendChild(coluna);
        }
    }

    // ======================================
    // RANKING
    // ======================================

    function renderizarRanking(concluidos) {
        const container = el("rankingServicos");
        container.replaceChildren();

        const contagem = new Map();

        for (const item of concluidos) {
            contagem.set(
                item.servico,
                (contagem.get(item.servico) || 0) + 1
            );
        }

        const ranking = [...contagem.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        if (!ranking.length) {
            const aviso = document.createElement("p");
            aviso.className = "grafico-vazio";
            aviso.textContent =
                "Nenhum atendimento concluído neste período.";
            container.appendChild(aviso);
            return;
        }

        const maior = ranking[0][1];

        for (const [nome, quantidade] of ranking) {
            const item = document.createElement("div");
            item.className = "ranking-item";

            const topo = document.createElement("div");
            topo.className = "ranking-topo";

            const titulo = document.createElement("span");
            titulo.textContent = nome;

            const total = document.createElement("strong");
            total.textContent = quantidade;

            topo.append(titulo, total);

            const trilho = document.createElement("div");
            trilho.className = "ranking-trilho";

            const progresso = document.createElement("div");
            progresso.className = "ranking-progresso";
            progresso.style.width =
                (quantidade / maior * 100) + "%";

            trilho.appendChild(progresso);
            item.append(topo, trilho);

            container.appendChild(item);
        }
    }

    // ======================================
    // HISTÓRICO
    // ======================================

    function renderizarHistorico(pagos) {
        const corpo = el("corpoRelatorios");
        corpo.replaceChildren();

        const ordenados = [...pagos].sort(
            (a, b) =>
                new Date(b.pagoEm) -
                new Date(a.pagoEm)
        );

        el("contadorRegistros").textContent =
            ordenados.length +
            (ordenados.length === 1
                ? " registro"
                : " registros");

        el("relatoriosVazio").hidden =
            ordenados.length > 0;

        for (const item of ordenados) {
            const linha = document.createElement("tr");

            const campos = [
                dataFormatada(item.pagoEm),
                item.cliente,
                item.servico,
                item.origem,
                item.formaDetalhada,
                moeda(item.valor)
            ];

            for (const campo of campos) {
                const td = document.createElement("td");
                td.textContent = campo;
                linha.appendChild(td);
            }

            corpo.appendChild(linha);
        }
    }

    // ======================================
    // RENDERIZAÇÃO GERAL
    // ======================================

    function renderizar() {
        if (!el("corpoRelatorios")) return;

        const pagos = recebimentos.filter(
            item => dentroPeriodo(item.pagoEm)
        );

        const abertos = pendentes.filter(
            item => dentroPeriodo(item.referenciaEm)
        );

        const concluidos = atendimentos.filter(
            item => dentroPeriodo(item.concluidoEm)
        );

        renderizarIndicadores(
            pagos,
            abertos,
            concluidos
        );

        renderizarGrafico(pagos);
        renderizarRanking(concluidos);
        renderizarHistorico(pagos);
    }

    // ======================================
    // ATUALIZAÇÃO ASSÍNCRONA
    // ======================================

    async function atualizar() {
        if (
            !el("corpoRelatorios") ||
            carregando
        ) {
            return false;
        }

        carregando = true;
        const minhaVersao = versao;

        try {
            const [fila, agendamentos] =
                await Promise.all([
                    Promise.resolve().then(lerFila),
                    consultarAgendamentos()
                ]);

            if (minhaVersao !== versao) {
                return false;
            }

            const dados = montarDados(
                fila,
                agendamentos
            );

            recebimentos = dados.pagos;
            pendentes = dados.abertos;
            atendimentos = dados.concluidos;

            renderizar();

            el("mensagemRelatorios").textContent =
                "Dados consultados no Supabase e " +
                "na Fila de Espera. Receitas usam " +
                "a data do pagamento; atendimentos " +
                "usam a data de conclusão.";

            return true;
        } catch (erro) {
            if (minhaVersao === versao) {
                console.error(
                    "Erro ao atualizar relatórios:",
                    erro
                );

                el("mensagemRelatorios").textContent =
                    "Não foi possível atualizar os " +
                    "relatórios. Verifique a conexão " +
                    "e os dados do Supabase.";
            }

            return false;
        } finally {
            if (minhaVersao === versao) {
                carregando = false;
            }
        }
    }

    // ======================================
    // EXPORTAÇÃO CSV
    // ======================================

    function escaparCSV(valor) {
        const texto = String(valor ?? "");

        const seguro = /^[=+\-@\t\r]/.test(texto)
            ? "'" + texto
            : texto;

        return '"' +
            seguro.replace(/"/g, '""') +
            '"';
    }

    function exportarCSV() {
        const pagos = recebimentos.filter(
            item => dentroPeriodo(item.pagoEm)
        );

        if (!pagos.length) {
            alert("Não há recebimentos para exportar.");
            return;
        }

        const linhas = [[
            "Data do recebimento",
            "Cliente",
            "Serviço",
            "Origem",
            "Forma de pagamento",
            "Valor (R$)",
            "Status"
        ]];

        for (const item of pagos) {
            linhas.push([
                dataFormatada(item.pagoEm),
                item.cliente,
                item.servico,
                item.origem,
                item.formaDetalhada,
                item.valor.toFixed(2).replace(".", ","),
                "Recebido"
            ]);
        }

        const conteudo = "\uFEFF" +
            linhas.map(
                linha => linha.map(
                    escaparCSV
                ).join(";")
            ).join("\r\n");

        const blob = new Blob(
            [conteudo],
            { type: "text/csv;charset=utf-8;" }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download =
            "relatorio-oficina-do-corte-" +
            diaLocal(new Date()) +
            ".csv";

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(
            () => URL.revokeObjectURL(url),
            1000
        );
    }

    // ======================================
    // EVENTOS
    // ======================================

    function alterarPeriodo() {
        const personalizado =
            el("filtroPeriodo").value ===
            "personalizado";

        el("grupoInicio").hidden = !personalizado;
        el("grupoFim").hidden = !personalizado;

        renderizar();
    }

    async function clicarAtualizar() {
        const botao = el("btnAtualizarRelatorios");

        botao.disabled = true;
        botao.textContent = "Atualizando...";

        clearTimeout(temporizador);

        const sucesso = await atualizar();

        if (!el("btnAtualizarRelatorios")) return;

        botao.disabled = false;

        if (!sucesso) {
            botao.textContent = "✕ Erro ao atualizar";
            botao.classList.remove("atualizado");
            botao.classList.add("erro");
            return;
        }

        botao.textContent = "✓ Dados atualizados!";
        botao.classList.remove("erro");
        botao.classList.add("atualizado");

        const horario = new Date().toLocaleTimeString(
            "pt-BR",
            {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit"
            }
        );

        el("mensagemRelatorios").textContent =
            "✓ Relatórios atualizados às " + horario;

        temporizador = setTimeout(() => {
            if (!el("btnAtualizarRelatorios")) return;

            botao.textContent = "↻ Atualizar";
            botao.classList.remove(
                "atualizado",
                "erro"
            );
        }, 3000);
    }

    async function clicarExportar() {
        const botao = el("btnExportar");

        botao.disabled = true;

        try {
            const sucesso = await atualizar();

            if (sucesso) {
                exportarCSV();
            }
        } finally {
            botao.disabled = false;
        }
    }

    function eventoStorage(evento) {
        if (
            evento.key === CHAVE_FILA ||
            evento.key === null
        ) {
            atualizar();
        }
    }

    // ======================================
    // INICIAR / DESTRUIR
    // ======================================

    function destruir() {
        versao++;

        controlador?.abort();
        controlador = null;

        clearTimeout(temporizador);
        temporizador = null;

        elementos = {};
        carregando = false;
        recebimentos = [];
        pendentes = [];
        atendimentos = [];
    }

    function iniciar() {
        destruir();

        const ausentes = IDS.filter(
            id => !$(id)
        );

        if (ausentes.length) {
            console.warn(
                "Elementos ausentes em Relatórios:",
                ausentes
            );
            return;
        }

        elementos = Object.fromEntries(
            IDS.map(id => [id, $(id)])
        );

        controlador = new AbortController();
        const signal = controlador.signal;

        el("filtroPeriodo").addEventListener(
            "change",
            alterarPeriodo,
            { signal }
        );

        el("dataInicio").addEventListener(
            "change",
            renderizar,
            { signal }
        );

        el("dataFim").addEventListener(
            "change",
            renderizar,
            { signal }
        );

        el("btnAtualizarRelatorios").addEventListener(
            "click",
            clicarAtualizar,
            { signal }
        );

        el("btnExportar").addEventListener(
            "click",
            clicarExportar,
            { signal }
        );

        window.addEventListener(
            "focus",
            atualizar,
            { signal }
        );

        window.addEventListener(
            "storage",
            eventoStorage,
            { signal }
        );

        alterarPeriodo();
        atualizar();

        console.log(
            "Módulo Relatórios iniciado."
        );
    }

    window.OficinaRelatorios = {
        iniciar,
        atualizar,
        destruir
    };

    if ($("corpoRelatorios")) {
        iniciar();
    }
})();
