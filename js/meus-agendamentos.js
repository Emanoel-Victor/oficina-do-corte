
/* ==========================================
   OFICINA DO CORTE
   MEUS AGENDAMENTOS - CLIENTE

   SUPABASE + AUTENTICAÇÃO
   HISTÓRICO + CANCELAMENTO SEGURO
========================================== */

import { supabase } from "./supabase-config.js";

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    // ======================================
    // ELEMENTOS
    // ======================================

    const $ = id => document.getElementById(id);

    const listaProximos = $("listaProximos");
    const listaHistorico = $("listaHistorico");
    const totalProximos = $("totalProximos");
    const totalHistorico = $("totalHistorico");
    const avatar = $("botaoPerfil");

    // ======================================
    // CONFIGURAÇÕES
    // ======================================

    const FUSO = "America/Fortaleza";
    const PRAZO_CANCELAMENTO_MINUTOS = 120;

    let carregando = false;
    let cancelando = false;
    let registrosAtuais = [];
    let usuarioAtual = null;
    let paginaAutorizada = false;

    const formatadorMoeda = new Intl.NumberFormat(
        "pt-BR",
        {
            style: "currency",
            currency: "BRL"
        }
    );

    // ======================================
    // ELEMENTOS E MENSAGENS
    // ======================================

    function criarElemento(tag, classe = "", texto) {
        const elemento = document.createElement(tag);

        if (classe) {
            elemento.className = classe;
        }

        if (texto !== undefined) {
            elemento.textContent = texto;
        }

        return elemento;
    }

    function mostrarMensagem(elemento, texto, erro = false) {
        if (!elemento) return;

        const aviso = criarElemento(
            "p",
            erro
                ? "mensagem-lista mensagem-erro"
                : "mensagem-lista",
            texto
        );

        elemento.replaceChildren(aviso);
    }

    // ======================================
    // FORMATAÇÃO
    // ======================================

    function formatarData(data) {
        const partes = String(data || "").split("-");

        return partes.length === 3
            ? `${partes[2]}/${partes[1]}/${partes[0]}`
            : String(data || "");
    }

    function formatarHorario(horario) {
        return String(horario || "").slice(0, 5);
    }

    function obterIniciais(nome) {
        const partes = String(nome || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        if (!partes.length) {
            return "CL";
        }

        if (partes.length === 1) {
            return partes[0]
                .slice(0, 2)
                .toUpperCase();
        }

        return (
            partes[0][0] +
            partes[partes.length - 1][0]
        ).toUpperCase();
    }

    function normalizarStatus(status) {
        return String(status || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .trim();
    }

    function classeStatus(status) {
        const valor = normalizarStatus(status);

        if (valor === "confirmado") {
            return "status-confirmado";
        }

        if (valor === "concluido") {
            return "status-concluido";
        }

        if (valor === "cancelado") {
            return "status-cancelado";
        }

        if (
            valor === "nao compareceu" ||
            valor === "falta"
        ) {
            return "status-falta";
        }

        return "status-pendente";
    }

    // ======================================
    // DATA E HORA DE NATAL
    // ======================================

    function partesFortaleza(data = new Date()) {
        const partes = new Intl.DateTimeFormat(
            "en-GB",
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

        const valores = {};

        for (const parte of partes) {
            if (parte.type !== "literal") {
                valores[parte.type] = Number(parte.value);
            }
        }

        return valores;
    }

    function minutosAbsolutos(data, horario) {
        const partesData = String(data || "")
            .split("-")
            .map(Number);

        const partesHora = formatarHorario(horario)
            .split(":")
            .map(Number);

        if (
            partesData.length !== 3 ||
            partesHora.length !== 2 ||
            partesData.some(n => !Number.isInteger(n)) ||
            partesHora.some(n => !Number.isInteger(n))
        ) {
            return NaN;
        }

        const [ano, mes, dia] = partesData;
        const [hora, minuto] = partesHora;

        if (
            ano < 2000 ||
            mes < 1 || mes > 12 ||
            dia < 1 || dia > 31 ||
            hora < 0 || hora > 23 ||
            minuto < 0 || minuto > 59
        ) {
            return NaN;
        }

        const instante = Date.UTC(
            ano,
            mes - 1,
            dia,
            hora,
            minuto
        );

        const dataValidada = new Date(instante);

        if (
            dataValidada.getUTCFullYear() !== ano ||
            dataValidada.getUTCMonth() !== mes - 1 ||
            dataValidada.getUTCDate() !== dia
        ) {
            return NaN;
        }

        return instante / 60000;
    }

    function agoraEmMinutos() {
        const p = partesFortaleza();

        return Date.UTC(
            p.year,
            p.month - 1,
            p.day,
            p.hour,
            p.minute,
            p.second
        ) / 60000;
    }

    function minutosAteAtendimento(registro) {
        return (
            minutosAbsolutos(
                registro.data,
                registro.horario
            ) - agoraEmMinutos()
        );
    }

    function podeCancelar(registro) {
        const minutos = minutosAteAtendimento(registro);

        return (
            normalizarStatus(registro.status) ===
                "confirmado" &&
            Number.isFinite(minutos) &&
            minutos > PRAZO_CANCELAMENTO_MINUTOS
        );
    }

    // ======================================
    // CLASSIFICAR AGENDAMENTOS
    // ======================================

    function separarAgendamentos(registros) {
        const proximos = [];
        const historico = [];

        for (const registro of registros) {
            const confirmado =
                normalizarStatus(registro.status) ===
                "confirmado";

            const minutos =
                minutosAteAtendimento(registro);

            if (
                confirmado &&
                Number.isFinite(minutos) &&
                minutos > 0
            ) {
                proximos.push(registro);
            } else {
                historico.push(registro);
            }
        }

        proximos.sort((a, b) =>
            minutosAbsolutos(a.data, a.horario) -
            minutosAbsolutos(b.data, b.horario)
        );

        historico.sort((a, b) =>
            minutosAbsolutos(b.data, b.horario) -
            minutosAbsolutos(a.data, a.horario)
        );

        return { proximos, historico };
    }

    // ======================================
    // CARTÃO DE AGENDAMENTO
    // ======================================

    function criarCard(agendamento) {
        const card = criarElemento(
            "article",
            "card-agendamento"
        );

        const topo = criarElemento(
            "div",
            "card-agendamento-topo"
        );

        const info = criarElemento(
            "div",
            "card-agendamento-info"
        );

        const icone = criarElemento(
            "div",
            "card-agendamento-icone",
            "✂"
        );

        const detalhes = criarElemento(
            "div",
            "card-agendamento-detalhes"
        );

        const nomeServico = criarElemento(
            "strong",
            "",
            agendamento.servico || "Serviço"
        );

        const dataHorario = criarElemento(
            "span",
            "",
            `${formatarData(agendamento.data)} • ` +
            formatarHorario(agendamento.horario)
        );

        detalhes.append(
            nomeServico,
            dataHorario
        );

        info.append(icone, detalhes);

        const status = criarElemento(
            "span",
            `status ${classeStatus(agendamento.status)}`,
            agendamento.status || "Pendente"
        );

        topo.append(info, status);

        const rodape = criarElemento(
            "div",
            "card-agendamento-rodape"
        );

        const preco = criarElemento(
            "strong",
            "card-agendamento-preco",
            formatadorMoeda.format(
                Number(agendamento.preco || 0)
            )
        );

        const duracao = criarElemento(
            "span",
            "",
            `${agendamento.duracao || 30} minutos`
        );

        duracao.style.color = "#aaaaaa";
        duracao.style.fontSize = "12px";

        rodape.append(preco, duracao);
        card.append(topo, rodape);

        // ==================================
        // BOTÃO DE CANCELAMENTO
        // ==================================

        if (podeCancelar(agendamento)) {
            const botao = criarElemento(
                "button",
                "botao-cancelar-cliente",
                "Cancelar agendamento"
            );

            botao.type = "button";

            botao.style.marginTop = "15px";
            botao.style.padding = "10px 14px";
            botao.style.border =
                "1px solid #b74b4b";
            botao.style.borderRadius = "8px";
            botao.style.background = "transparent";
            botao.style.color = "#ff9999";
            botao.style.cursor = "pointer";
            botao.style.fontWeight = "600";

            botao.addEventListener("click", () => {
                cancelarAgendamento(
                    agendamento,
                    botao
                );
            });

            card.appendChild(botao);
        }

        return card;
    }

    // ======================================
    // RENDERIZAR LISTAS
    // ======================================

    function renderizarLista(
        elemento,
        registros,
        mensagemVazia
    ) {
        if (!elemento) return;

        elemento.replaceChildren();

        if (!registros.length) {
            mostrarMensagem(
                elemento,
                mensagemVazia
            );
            return;
        }

        for (const registro of registros) {
            elemento.appendChild(
                criarCard(registro)
            );
        }
    }

    function renderizar(registros) {
        registrosAtuais = registros;

        const { proximos, historico } =
            separarAgendamentos(registros);

        if (totalProximos) {
            totalProximos.textContent =
                proximos.length;
        }

        if (totalHistorico) {
            totalHistorico.textContent =
                historico.length;
        }

        renderizarLista(
            listaProximos,
            proximos,
            "Você não possui próximos agendamentos confirmados."
        );

        renderizarLista(
            listaHistorico,
            historico,
            "Você ainda não possui histórico de agendamentos."
        );
    }

    // ======================================
    // CANCELAR AGENDAMENTO
    // ======================================

    async function cancelarAgendamento(
        agendamento,
        botao
    ) {
        if (
            cancelando ||
            carregando ||
            !paginaAutorizada
        ) {
            return;
        }

        if (!podeCancelar(agendamento)) {
            alert(
                "O cancelamento deve ser realizado " +
                "com mais de 2 horas de antecedência."
            );

            renderizar(registrosAtuais);
            return;
        }

        const confirmado = window.confirm(
            "Deseja realmente cancelar este agendamento?\n\n" +
            `Serviço: ${agendamento.servico}\n` +
            `Data: ${formatarData(agendamento.data)}\n` +
            `Horário: ${formatarHorario(agendamento.horario)}\n\n` +
            "Esta ação não poderá ser desfeita pelo cliente."
        );

        if (!confirmado) {
            return;
        }

        cancelando = true;
        botao.disabled = true;
        botao.textContent = "Cancelando...";

        try {
            // A função SQL valida novamente:
            // - usuário autenticado
            // - proprietário do agendamento
            // - status Confirmado
            // - antecedência superior a 2 horas

            const { data, error } = await supabase.rpc(
                "cancelar_agendamento_cliente",
                {
                    p_agendamento_id: agendamento.id
                }
            );

            if (error) {
                throw error;
            }

            if (data !== true) {
                throw new Error(
                    "O servidor não confirmou o cancelamento."
                );
            }

            await carregarAgendamentos();

            alert(
                "Agendamento cancelado com sucesso!"
            );

        } catch (erro) {
            console.error(
                "Erro ao cancelar agendamento:",
                erro
            );

            alert(
                "Não foi possível cancelar o agendamento.\n" +
                String(
                    erro?.message ||
                    "Tente novamente."
                )
            );

            await carregarAgendamentos();

        } finally {
            cancelando = false;

            if (botao.isConnected) {
                botao.disabled = false;
                botao.textContent =
                    "Cancelar agendamento";
            }
        }
    }

    // ======================================
    // VERIFICAR ACESSO DO CLIENTE
    // ======================================

    async function verificarAcesso() {
        const { data, error } =
            await supabase.auth.getUser();

        if (error || !data?.user) {
            paginaAutorizada = false;

            window.location.replace(
                "../index.html"
            );

            return null;
        }

        const usuario = data.user;

        const {
            data: proprietario,
            error: erroProprietario
        } = await supabase
            .from("proprietarios")
            .select("user_id")
            .eq("user_id", usuario.id)
            .maybeSingle();

        if (erroProprietario) {
            throw erroProprietario;
        }

        if (proprietario) {
            paginaAutorizada = false;

            window.location.replace(
                "dashboard.html"
            );

            return null;
        }

        paginaAutorizada = true;
        usuarioAtual = usuario;

        return usuario;
    }

    // ======================================
    // CONSULTAR AGENDAMENTOS
    // ======================================

    async function carregarAgendamentos() {
        if (carregando) {
            return;
        }

        carregando = true;

        mostrarMensagem(
            listaProximos,
            "Carregando seus agendamentos..."
        );

        mostrarMensagem(
            listaHistorico,
            "Carregando histórico..."
        );

        try {
            const usuario = await verificarAcesso();

            if (!usuario) {
                return;
            }

            if (avatar) {
                const nome =
                    usuario.user_metadata?.nome ||
                    usuario.user_metadata?.full_name ||
                    usuario.email?.split("@")[0] ||
                    "Cliente";

                avatar.textContent =
                    obterIniciais(nome);

                avatar.setAttribute(
                    "aria-label",
                    "Abrir meu perfil"
                );
            }

            const { data, error } = await supabase
                .from("agendamentos")
                .select(
                    "id, cliente, servico, preco, " +
                    "data, horario, duracao, status"
                )
                .eq("cliente_id", usuario.id)
                .order("data", {
                    ascending: false
                })
                .order("horario", {
                    ascending: false
                });

            if (error) {
                throw error;
            }

            renderizar(data || []);

            console.log(
                "Oficina do Corte: " +
                "agendamentos carregados."
            );

        } catch (erro) {
            console.error(
                "Erro ao carregar agendamentos:",
                erro
            );

            mostrarMensagem(
                listaProximos,
                "Não foi possível carregar seus agendamentos.",
                true
            );

            mostrarMensagem(
                listaHistorico,
                "Não foi possível carregar o histórico.",
                true
            );

        } finally {
            carregando = false;
        }
    }

    // ======================================
    // ATUALIZAÇÃO AUTOMÁTICA
    // ======================================

    document.addEventListener(
        "visibilitychange",
        () => {
            if (
                !document.hidden &&
                !cancelando &&
                !carregando
            ) {
                carregarAgendamentos();
            }
        }
    );

    window.addEventListener(
        "pageshow",
        evento => {
            if (
                evento.persisted &&
                !cancelando &&
                !carregando
            ) {
                carregarAgendamentos();
            }
        }
    );

    // ======================================
    // INICIALIZAÇÃO
    // ======================================

    carregarAgendamentos();
});
