
/* ==========================================
   OFICINA DO CORTE
   PÁGINA INICIAL DO CLIENTE

   AUTENTICAÇÃO + AGENDAMENTOS REAIS
   SUPABASE
========================================== */

import { supabase } from "./supabase-config.js";

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    // ======================================
    // ELEMENTOS
    // ======================================

    const $ = id => document.getElementById(id);

    const nomeCliente = $("nomeCliente");
    const botaoPerfil = $("botaoPerfil");
    const listaAgendamentos = $("listaMeusAgendamentos");

    // ======================================
    // CONFIGURAÇÕES
    // ======================================

    const PAGINAS = {
        inicio: "inicio.html",
        agendar: "agendar.html",
        servicos: "catalogo.html",
        agendamentos: "meus-agendamentos.html",
        perfil: "perfil.html"
    };

    const LIMITE_AGENDAMENTOS = 3;
    const FUSO_HORARIO = "America/Fortaleza";

    let usuarioAtual = null;
    let carregando = false;

    // ======================================
    // NAVEGAÇÃO
    // ======================================

    function configurarLink(id, pagina) {
        const elemento = $(id);
        const destino = PAGINAS[pagina];

        if (elemento && destino) {
            elemento.href = destino;
        }
    }

    configurarLink("botaoAgendar", "agendar");
    configurarLink("botaoServicos", "servicos");
    configurarLink(
        "verTodosAgendamentos",
        "agendamentos"
    );

    configurarLink("menuInicio", "inicio");
    configurarLink(
        "menuAgendamentos",
        "agendamentos"
    );
    configurarLink("menuPerfil", "perfil");
    configurarLink("botaoPerfil", "perfil");

    // ======================================
    // FUNÇÕES AUXILIARES
    // ======================================

    function limparTexto(valor) {
        return String(valor ?? "").trim();
    }

    function primeiroNome(nome) {
        return (
            limparTexto(nome).split(/\s+/)[0] ||
            "Cliente"
        );
    }

    function iniciais(nome) {
        const partes = limparTexto(nome)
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

    function formatarData(data) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(data || "")) {
            return "Data não informada";
        }

        const [ano, mes, dia] = data.split("-");

        return `${dia}/${mes}/${ano}`;
    }

    function formatarHorario(horario) {
        return (
            limparTexto(horario).slice(0, 5) ||
            "--:--"
        );
    }

    function formatarPreco(preco) {
        return new Intl.NumberFormat("pt-BR", {
            style: "currency",
            currency: "BRL"
        }).format(Number(preco) || 0);
    }

    // ======================================
    // DATA E HORA DE NATAL
    // ======================================

    function agoraFortaleza() {
        const partes = new Intl.DateTimeFormat(
            "en-GB",
            {
                timeZone: FUSO_HORARIO,
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
                hourCycle: "h23"
            }
        ).formatToParts(new Date());

        const obter = tipo =>
            partes.find(
                parte => parte.type === tipo
            )?.value;

        return {
            data:
                `${obter("year")}-` +
                `${obter("month")}-` +
                `${obter("day")}`,

            horario:
                `${obter("hour")}:` +
                `${obter("minute")}:` +
                `${obter("second")}`
        };
    }

    // ======================================
    // MENSAGENS
    // ======================================

    function mostrarMensagem(texto) {
        if (!listaAgendamentos) {
            return;
        }

        listaAgendamentos.replaceChildren();

        const mensagem = document.createElement("p");

        mensagem.className =
            "mensagem-agendamentos";

        mensagem.textContent = texto;

        mensagem.style.color = "#aaaaaa";
        mensagem.style.fontSize = "13px";
        mensagem.style.padding = "20px 0";

        listaAgendamentos.appendChild(mensagem);

        listaAgendamentos.setAttribute(
            "aria-busy",
            "false"
        );
    }

    // ======================================
    // IDENTIDADE DO CLIENTE
    // ======================================

    function atualizarIdentidade(usuario) {
        const nome =
            usuario.user_metadata?.nome ||
            usuario.user_metadata?.full_name ||
            usuario.email?.split("@")[0] ||
            "Cliente";

        const nomeLimpo = limparTexto(nome);

        if (nomeCliente) {
            nomeCliente.textContent =
                `Olá, ${primeiroNome(nomeLimpo)}!`;
        }

        if (botaoPerfil) {
            botaoPerfil.textContent =
                iniciais(nomeLimpo);

            botaoPerfil.setAttribute(
                "aria-label",
                "Abrir meu perfil"
            );
        }
    }

    // ======================================
    // CARTÃO DE AGENDAMENTO
    // ======================================

    function criarCartao(agendamento) {
        const artigo =
            document.createElement("article");

        artigo.className = "agendamento";

        const avatar =
            document.createElement("div");

        avatar.className = "avatar";
        avatar.textContent = "✂";

        const detalhes =
            document.createElement("div");

        detalhes.className = "detalhes";

        const servico =
            document.createElement("strong");

        servico.textContent =
            limparTexto(agendamento.servico) ||
            "Atendimento";

        const dataHorario =
            document.createElement("span");

        dataHorario.textContent =
            `${formatarData(agendamento.data)} • ` +
            `${formatarHorario(agendamento.horario)}`;

        const preco =
            document.createElement("small");

        preco.textContent =
            formatarPreco(agendamento.preco);

        preco.style.color = "#e3b341";
        preco.style.display = "block";
        preco.style.marginTop = "5px";

        detalhes.append(
            servico,
            dataHorario,
            preco
        );

        const status =
            document.createElement("span");

        status.className = "status";

        status.textContent =
            limparTexto(agendamento.status) ||
            "Confirmado";

        artigo.append(
            avatar,
            detalhes,
            status
        );

        return artigo;
    }

    // ======================================
    // CONSULTAR PRÓXIMOS AGENDAMENTOS
    // ======================================

    async function carregarAgendamentos(usuarioId) {
        if (!listaAgendamentos || carregando) {
            return;
        }

        carregando = true;

        mostrarMensagem(
            "Carregando seus agendamentos..."
        );

        listaAgendamentos.setAttribute(
            "aria-busy",
            "true"
        );

        try {
            const agora = agoraFortaleza();

            const { data, error } = await supabase
                .from("agendamentos")
                .select(
                    "id,servico,preco,data,horario,status"
                )
                .eq("cliente_id", usuarioId)
                .eq("status", "Confirmado")
                .or(
                    `data.gt.${agora.data},` +
                    `and(data.eq.${agora.data},` +
                    `horario.gt.${agora.horario})`
                )
                .order("data", {
                    ascending: true
                })
                .order("horario", {
                    ascending: true
                })
                .limit(LIMITE_AGENDAMENTOS);

            if (error) {
                throw error;
            }

            const agendamentos = data || [];

            if (!agendamentos.length) {
                mostrarMensagem(
                    "Você não possui próximos " +
                    "agendamentos confirmados."
                );
                return;
            }

            listaAgendamentos.replaceChildren();

            for (const agendamento of agendamentos) {
                listaAgendamentos.appendChild(
                    criarCartao(agendamento)
                );
            }

        } catch (erro) {
            console.error(
                "Erro ao carregar agendamentos:",
                erro
            );

            mostrarMensagem(
                "Não foi possível carregar seus " +
                "agendamentos. Atualize a página " +
                "e tente novamente."
            );

        } finally {
            carregando = false;

            listaAgendamentos.setAttribute(
                "aria-busy",
                "false"
            );
        }
    }

    // ======================================
    // AUTENTICAÇÃO
    // ======================================

    async function iniciarPagina() {
        try {
            const { data, error } =
                await supabase.auth.getUser();

            if (error || !data?.user) {
                window.location.replace(
                    "../index.html"
                );
                return;
            }

            const usuario = data.user;

            // Verificar se é proprietário.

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
                window.location.replace(
                    "dashboard.html"
                );
                return;
            }

            usuarioAtual = usuario;

            atualizarIdentidade(usuario);

            await carregarAgendamentos(
                usuario.id
            );

            console.log(
                "Oficina do Corte: " +
                "página inicial carregada."
            );

        } catch (erro) {
            console.error(
                "Erro ao iniciar página do cliente:",
                erro
            );

            if (nomeCliente) {
                nomeCliente.textContent =
                    "Não foi possível carregar seu perfil.";
            }

            mostrarMensagem(
                "Não foi possível verificar sua conta. " +
                "Atualize a página e tente novamente."
            );
        }
    }

    // ======================================
    // ATUALIZAR AO VOLTAR PARA A PÁGINA
    // ======================================

    window.addEventListener("pageshow", evento => {
        if (
            evento.persisted &&
            usuarioAtual
        ) {
            carregarAgendamentos(
                usuarioAtual.id
            );
        }
    });

    // Atualiza ao retornar de outra aba.

    document.addEventListener(
        "visibilitychange",
        () => {
            if (
                !document.hidden &&
                usuarioAtual
            ) {
                carregarAgendamentos(
                    usuarioAtual.id
                );
            }
        }
    );

    // ======================================
    // INICIALIZAÇÃO
    // ======================================

    iniciarPagina();
});
