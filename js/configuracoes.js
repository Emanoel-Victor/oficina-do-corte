
import { supabase } from "./supabase-config.js";

// ==========================================
// OFICINA DO CORTE - CONFIGURAÇÕES
// INTEGRAÇÃO COM SUPABASE
// ==========================================

(() => {
    "use strict";

    const CHAVE = "configuracoesOficinaDoCorte";
    const ID_CONFIGURACOES = 1;

    const DIAS = [
        "Domingo",
        "Segunda-feira",
        "Terça-feira",
        "Quarta-feira",
        "Quinta-feira",
        "Sexta-feira",
        "Sábado"
    ];

    const HORARIOS_PADRAO = [
        {
            ativo: true,
            periodos: [
                { inicio: "09:00", fim: "12:00" }
            ]
        },
        {
            ativo: false,
            periodos: []
        },
        ...Array.from({ length: 5 }, () => ({
            ativo: true,
            periodos: [
                { inicio: "08:30", fim: "12:00" },
                { inicio: "14:30", fim: "19:00" }
            ]
        }))
    ];

    const PADRAO = {
        nome: "Oficina do Corte",
        telefone: "",
        endereco: "",
        horarios: HORARIOS_PADRAO,
        intervaloAgendamento: 30,
        duracaoPadrao: 30,
        antecedenciaMinima: 0,
        percentualReembolso: 50
    };

    const IDS = [
        "formConfiguracoes",
        "listaHorarios",
        "mensagemConfiguracoes",
        "nomeBarbearia",
        "telefoneBarbearia",
        "enderecoBarbearia",
        "intervaloAgendamento",
        "duracaoPadrao",
        "antecedenciaMinima",
        "percentualReembolso"
    ];

    let elementos = {};
    let controlador = null;
    let salvando = false;
    let carregando = false;
    let versaoModulo = 0;

    const $ = id => document.getElementById(id);
    const el = id => elementos[id];

    // ======================================
    // FUNÇÕES AUXILIARES
    // ======================================

    function copiar(valor) {
        return JSON.parse(JSON.stringify(valor));
    }

    function moduloAtivo(versao) {
        return (
            versao === versaoModulo &&
            Boolean(el("formConfiguracoes")) &&
            el("formConfiguracoes").isConnected
        );
    }

    function mostrarMensagem(texto, erro = false) {
        const mensagem = el("mensagemConfiguracoes");

        if (!mensagem) return;

        mensagem.style.color =
            erro ? "#ff9999" : "#81e6a2";

        mensagem.textContent = texto;
    }

    function bloquearFormulario(bloquear) {
        const formulario = el("formConfiguracoes");

        if (!formulario) return;

        formulario
            .querySelectorAll(
                "input, select, button"
            )
            .forEach(campo => {
                campo.disabled = bloquear;
            });

        if (!bloquear) {
            atualizarEstadoHorarios();
        }
    }

    function minutos(horario) {
        const partes = String(horario).split(":");

        if (partes.length !== 2) {
            return NaN;
        }

        const horas = Number(partes[0]);
        const mins = Number(partes[1]);

        if (
            !Number.isInteger(horas) ||
            !Number.isInteger(mins) ||
            horas < 0 ||
            horas > 23 ||
            mins < 0 ||
            mins > 59
        ) {
            return NaN;
        }

        return horas * 60 + mins;
    }

    // ======================================
    // CONVERTER DADOS DO SUPABASE
    // ======================================

    function converterDoBanco(dados) {
        return {
            nome: dados.nome ?? PADRAO.nome,

            telefone: dados.telefone ?? "",

            endereco: dados.endereco ?? "",

            horarios:
                Array.isArray(dados.horarios) &&
                dados.horarios.length === 7
                    ? dados.horarios
                    : copiar(HORARIOS_PADRAO),

            intervaloAgendamento:
                dados.intervalo_agendamento ??
                PADRAO.intervaloAgendamento,

            duracaoPadrao:
                dados.duracao_padrao ??
                PADRAO.duracaoPadrao,

            antecedenciaMinima:
                dados.antecedencia_minima ??
                PADRAO.antecedenciaMinima,

            percentualReembolso:
                dados.percentual_reembolso ??
                PADRAO.percentualReembolso
        };
    }

    function converterParaBanco(config) {
        return {
            nome: config.nome,
            telefone: config.telefone,
            endereco: config.endereco,
            horarios: config.horarios,

            intervalo_agendamento:
                config.intervaloAgendamento,

            duracao_padrao:
                config.duracaoPadrao,

            antecedencia_minima:
                config.antecedenciaMinima,

            percentual_reembolso:
                config.percentualReembolso,

            atualizado_em:
                new Date().toISOString()
        };
    }

    // ======================================
    // CRIAR CAMPOS DE HORÁRIO
    // ======================================

    function criarCampoHorario(
        dia,
        periodo,
        tipo,
        valor
    ) {
        const input = document.createElement("input");

        input.type = "time";
        input.value = valor || "";

        input.dataset.dia = String(dia);
        input.dataset.periodo = String(periodo);
        input.dataset.tipo = tipo;

        input.setAttribute(
            "aria-label",
            `${DIAS[dia]} - ${periodo + 1}º período - ${tipo}`
        );

        return input;
    }

    function atualizarEstadoHorarios() {
        const lista = el("listaHorarios");

        if (!lista) return;

        lista.querySelectorAll(".config-dia")
            .forEach(bloco => {
                const checkbox = bloco.querySelector(
                    "[data-dia-ativo]"
                );

                const fechado =
                    !checkbox || !checkbox.checked;

                bloco.classList.toggle(
                    "fechado",
                    fechado
                );

                bloco.querySelectorAll(
                    'input[type="time"]'
                ).forEach(campo => {
                    campo.disabled = fechado;
                });
            });
    }

    // ======================================
    // RENDERIZAR HORÁRIOS
    // ======================================

    function renderizarHorarios(horarios) {
        const lista = el("listaHorarios");

        lista.replaceChildren();

        DIAS.forEach((nomeDia, indiceDia) => {
            const dados = horarios[indiceDia] || {
                ativo: false,
                periodos: []
            };

            const bloco = document.createElement("div");
            bloco.className = "config-dia";

            const topo = document.createElement("div");
            topo.className = "config-dia-topo";

            const nome = document.createElement("span");
            nome.className = "config-dia-nome";
            nome.textContent = nomeDia;

            const label = document.createElement("label");
            label.className = "config-dia-ativo";

            const checkbox = document.createElement("input");
            checkbox.type = "checkbox";
            checkbox.checked = Boolean(dados.ativo);
            checkbox.dataset.diaAtivo = String(indiceDia);

            label.append(checkbox, "Aberto");
            topo.append(nome, label);

            const periodos = document.createElement("div");
            periodos.className = "config-periodos";

            for (let i = 0; i < 2; i++) {
                const periodo = dados.periodos?.[i] || {
                    inicio: "",
                    fim: ""
                };

                const grupo = document.createElement("div");
                grupo.className = "config-periodo";

                const titulo = document.createElement("label");
                titulo.textContent =
                    i === 0
                        ? "1º período"
                        : "2º período (opcional)";

                const rotuloInicio =
                    document.createElement("label");
                rotuloInicio.textContent = "Abertura";

                const inicio = criarCampoHorario(
                    indiceDia,
                    i,
                    "inicio",
                    periodo.inicio
                );

                const rotuloFim =
                    document.createElement("label");
                rotuloFim.textContent = "Fechamento";

                const fim = criarCampoHorario(
                    indiceDia,
                    i,
                    "fim",
                    periodo.fim
                );

                grupo.append(
                    titulo,
                    rotuloInicio,
                    inicio,
                    rotuloFim,
                    fim
                );

                periodos.appendChild(grupo);
            }

            checkbox.addEventListener(
                "change",
                atualizarEstadoHorarios
            );

            bloco.append(topo, periodos);
            lista.appendChild(bloco);
        });

        atualizarEstadoHorarios();
    }

    // ======================================
    // PREENCHER FORMULÁRIO
    // ======================================

    function preencherFormulario(config) {
        el("nomeBarbearia").value =
            config.nome ?? "";

        el("telefoneBarbearia").value =
            config.telefone ?? "";

        el("enderecoBarbearia").value =
            config.endereco ?? "";

        el("intervaloAgendamento").value =
            String(config.intervaloAgendamento);

        el("duracaoPadrao").value =
            config.duracaoPadrao;

        el("antecedenciaMinima").value =
            config.antecedenciaMinima;

        el("percentualReembolso").value =
            config.percentualReembolso;

        renderizarHorarios(config.horarios);
    }

    // ======================================
    // COLETAR HORÁRIOS
    // ======================================

    function coletarHorarios() {
        const lista = el("listaHorarios");

        return DIAS.map((nomeDia, indiceDia) => {
            const checkbox = lista.querySelector(
                `[data-dia-ativo="${indiceDia}"]`
            );

            if (!checkbox) {
                throw new Error(
                    `Campo ausente: ${nomeDia}.`
                );
            }

            if (!checkbox.checked) {
                return {
                    ativo: false,
                    periodos: []
                };
            }

            const periodos = [];

            for (let i = 0; i < 2; i++) {
                const seletor =
                    `[data-dia="${indiceDia}"]` +
                    `[data-periodo="${i}"]`;

                const campoInicio = lista.querySelector(
                    seletor + `[data-tipo="inicio"]`
                );

                const campoFim = lista.querySelector(
                    seletor + `[data-tipo="fim"]`
                );

                if (!campoInicio || !campoFim) {
                    throw new Error(
                        `Horários incompletos: ${nomeDia}.`
                    );
                }

                const inicio = campoInicio.value;
                const fim = campoFim.value;

                if (!inicio && !fim) continue;

                if (!inicio || !fim) {
                    throw new Error(
                        `${nomeDia}: preencha abertura e fechamento.`
                    );
                }

                if (
                    !Number.isFinite(minutos(inicio)) ||
                    !Number.isFinite(minutos(fim)) ||
                    minutos(inicio) >= minutos(fim)
                ) {
                    throw new Error(
                        `${nomeDia}: horário de abertura ou fechamento inválido.`
                    );
                }

                periodos.push({ inicio, fim });
            }

            if (!periodos.length) {
                throw new Error(
                    `${nomeDia}: informe pelo menos um período.`
                );
            }

            periodos.sort(
                (a, b) =>
                    minutos(a.inicio) -
                    minutos(b.inicio)
            );

            for (let i = 1; i < periodos.length; i++) {
                if (
                    minutos(periodos[i].inicio) <
                    minutos(periodos[i - 1].fim)
                ) {
                    throw new Error(
                        `${nomeDia}: os períodos não podem se sobrepor.`
                    );
                }
            }

            return {
                ativo: true,
                periodos
            };
        });
    }

    // ======================================
    // VALIDAR NÚMEROS
    // ======================================

    function numeroCampo(id, minimo, maximo) {
        const campo = el(id);
        const valor = Number(campo.value);

        if (
            campo.value.trim() === "" ||
            !Number.isFinite(valor) ||
            !Number.isInteger(valor) ||
            valor < minimo ||
            valor > maximo
        ) {
            throw new Error(
                `Valor inválido no campo: ${
                    campo.labels?.[0]?.textContent?.trim() ||
                    id
                }.`
            );
        }

        return valor;
    }

    // ======================================
    // COLETAR CONFIGURAÇÕES
    // ======================================

    function coletarConfiguracoes() {
        const nome = el("nomeBarbearia").value.trim();

        if (!nome || nome.length > 100) {
            throw new Error(
                "Informe um nome válido para a barbearia."
            );
        }

        const intervalo = numeroCampo(
            "intervaloAgendamento",
            15,
            60
        );

        if (![15, 30, 60].includes(intervalo)) {
            throw new Error(
                "Intervalo de agendamento inválido."
            );
        }

        const duracao = numeroCampo(
            "duracaoPadrao",
            15,
            240
        );

        if (duracao % 5 !== 0) {
            throw new Error(
                "A duração deve ser múltipla de 5 minutos."
            );
        }

        const antecedencia = numeroCampo(
            "antecedenciaMinima",
            0,
            1440
        );

        if (antecedencia % 5 !== 0) {
            throw new Error(
                "A antecedência deve ser múltipla de 5 minutos."
            );
        }

        return {
            nome,

            telefone:
                el("telefoneBarbearia").value.trim(),

            endereco:
                el("enderecoBarbearia").value.trim(),

            horarios: coletarHorarios(),

            intervaloAgendamento: intervalo,

            duracaoPadrao: duracao,

            antecedenciaMinima: antecedencia,

            percentualReembolso: numeroCampo(
                "percentualReembolso",
                0,
                100
            )
        };
    }

    // ======================================
    // CARREGAR DO SUPABASE
    // ======================================

    async function atualizar() {
        const versao = versaoModulo;

        if (!moduloAtivo(versao) || carregando) {
            return;
        }

        carregando = true;
        bloquearFormulario(true);

        mostrarMensagem(
            "Carregando configurações..."
        );

        try {
            const { data, error } = await supabase
                .from("configuracoes")
                .select("*")
                .eq("id", ID_CONFIGURACOES)
                .single();

            if (error) {
                throw error;
            }

            if (!data) {
                throw new Error(
                    "Registro de configurações não encontrado."
                );
            }

            if (!moduloAtivo(versao)) {
                return;
            }

            const config = converterDoBanco(data);

            preencherFormulario(config);

            // Mantém o cache local compatível
            // com o calendário atual.
            localStorage.setItem(
                CHAVE,
                JSON.stringify(config)
            );

            mostrarMensagem("");

            console.log(
                "Configurações carregadas do Supabase."
            );

        } catch (erro) {
            if (!moduloAtivo(versao)) return;

            console.error(
                "Erro ao carregar configurações:",
                erro
            );

            mostrarMensagem(
                "Não foi possível carregar as configurações do Supabase. Confira sua conexão e tente novamente.",
                true
            );

        } finally {
            if (moduloAtivo(versao)) {
                carregando = false;
                bloquearFormulario(false);
            }
        }
    }

    // ======================================
    // SALVAR NO SUPABASE
    // ======================================

    async function salvar(evento) {
        evento.preventDefault();

        if (salvando || carregando) {
            return;
        }

        const versao = versaoModulo;
        let config;

        try {
            config = coletarConfiguracoes();
        } catch (erro) {
            mostrarMensagem(
                erro.message ||
                "Verifique os campos do formulário.",
                true
            );
            return;
        }

        salvando = true;
        bloquearFormulario(true);

        mostrarMensagem(
            "Salvando configurações..."
        );

        try {
            const dadosBanco =
                converterParaBanco(config);

            const { data, error } = await supabase
                .from("configuracoes")
                .update(dadosBanco)
                .eq("id", ID_CONFIGURACOES)
                .select("id")
                .single();

            if (error) {
                throw error;
            }

            if (!data || data.id !== ID_CONFIGURACOES) {
                throw new Error(
                    "O Supabase não confirmou a atualização."
                );
            }

            if (!moduloAtivo(versao)) {
                return;
            }

            // Atualiza cache somente depois
            // da confirmação do banco.
            localStorage.setItem(
                CHAVE,
                JSON.stringify(config)
            );

            mostrarMensagem(
                "✓ Configurações salvas no Supabase com sucesso!"
            );

            console.log(
                "Configurações atualizadas no Supabase."
            );

        } catch (erro) {
            if (!moduloAtivo(versao)) return;

            console.error(
                "Erro ao salvar configurações:",
                erro
            );

            mostrarMensagem(
                "Não foi possível salvar no Supabase: " +
                (erro.message || "erro desconhecido."),
                true
            );

        } finally {
            if (moduloAtivo(versao)) {
                salvando = false;
                bloquearFormulario(false);
            }
        }
    }

    // ======================================
    // CICLO DE VIDA DO MÓDULO
    // ======================================

    function destruir() {
        versaoModulo++;

        controlador?.abort();
        controlador = null;

        elementos = {};
        salvando = false;
        carregando = false;
    }

    function iniciar() {
        destruir();

        const ausentes = IDS.filter(id => !$(id));

        if (ausentes.length) {
            console.warn(
                "Configurações: elementos ausentes:",
                ausentes
            );
            return;
        }

        elementos = Object.fromEntries(
            IDS.map(id => [id, $(id)])
        );

        controlador = new AbortController();

        el("formConfiguracoes").addEventListener(
            "submit",
            salvar,
            {
                signal: controlador.signal
            }
        );

        atualizar();

        console.log(
            "Módulo Configurações iniciado."
        );
    }

    window.OficinaConfiguracoes = {
        iniciar,
        atualizar,
        destruir
    };

    // Inicialização ao abrir diretamente.
    // A navegação dinâmica também pode
    // executar OficinaConfiguracoes.iniciar().
    if ($("formConfiguracoes")) {
        iniciar();
    }

})();
