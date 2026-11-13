
/* ==========================================
   OFICINA DO CORTE
   ETAPA 3 - CONFIRMAÇÃO ONLINE
   AUTENTICAÇÃO + SUPABASE
========================================== */

import { supabase } from "./supabase-config.js";

(() => {
    "use strict";

    console.log("CONFIRMAÇÃO SUPABASE CARREGADA!");

    // ======================================
    // 1. ELEMENTOS DA PÁGINA
    // ======================================

    const nomeServico =
        document.getElementById("nomeServico");

    const precoServico =
        document.getElementById("precoServico");

    const dataAgendamento =
        document.getElementById("dataAgendamento");

    const horarioAgendamento =
        document.getElementById("horarioAgendamento");

    const nomeCliente =
        document.getElementById("nomeCliente");

    const telefoneCliente =
        document.getElementById("telefoneCliente");

    const btnConfirmar =
        document.getElementById("btnConfirmar");

    // ======================================
    // 2. CONFIGURAÇÕES
    // ======================================

    const CHAVE_TEMPORARIA =
        "agendamentoTemporario";

    let agendamento = null;
    let servicoAtual = null;

    let processando = false;
    let confirmado = false;

    // ======================================
    // 3. FUNÇÕES AUXILIARES
    // ======================================

    function formatarMoeda(valor) {
        return Number(valor).toLocaleString(
            "pt-BR",
            {
                style: "currency",
                currency: "BRL"
            }
        );
    }

    function formatarDataBR(data) {
        if (
            typeof data !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(data)
        ) {
            return "Data inválida";
        }

        const [ano, mes, dia] =
            data.split("-");

        return `${dia}/${mes}/${ano}`;
    }

    function validarData(data) {
        if (
            typeof data !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(data)
        ) {
            return false;
        }

        const [ano, mes, dia] =
            data.split("-").map(Number);

        const resultado = new Date(
            ano,
            mes - 1,
            dia
        );

        return (
            resultado.getFullYear() === ano &&
            resultado.getMonth() === mes - 1 &&
            resultado.getDate() === dia
        );
    }

    function validarHorario(horario) {
        if (
            typeof horario !== "string" ||
            !/^\d{2}:\d{2}$/.test(horario)
        ) {
            return false;
        }

        const [horas, minutos] =
            horario.split(":").map(Number);

        return (
            horas >= 0 &&
            horas <= 23 &&
            minutos >= 0 &&
            minutos <= 59
        );
    }

    function validarNome(nome) {
        const partes = String(nome || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        return (
            partes.length >= 2 &&
            nome.trim().length >= 5 &&
            nome.trim().length <= 120
        );
    }

    function validarTelefone(telefone) {
        const numeros =
            String(telefone || "").replace(/\D/g, "");

        return (
            numeros.length === 10 ||
            numeros.length === 11
        );
    }

    function definirCarregamento(ativo) {
        processando = ativo;

        btnConfirmar.disabled =
            ativo || confirmado;

        btnConfirmar.textContent = confirmado
            ? "Agendamento confirmado!"
            : ativo
                ? "Confirmando agendamento..."
                : "Confirmar agendamento →";
    }

    // ======================================
    // 4. AGENDAMENTO TEMPORÁRIO
    // ======================================

    function carregarAgendamentoTemporario() {
        const texto = localStorage.getItem(
            CHAVE_TEMPORARIA
        );

        if (!texto) {
            throw new Error(
                "Nenhum agendamento foi selecionado."
            );
        }

        let registro;

        try {
            registro = JSON.parse(texto);
        } catch {
            throw new Error(
                "Os dados do agendamento são inválidos."
            );
        }

        if (
            !registro ||
            typeof registro !== "object" ||
            !registro.servico ||
            registro.servico.id == null ||
            !validarData(registro.data) ||
            !validarHorario(registro.horario)
        ) {
            throw new Error(
                "Selecione novamente a data e o horário."
            );
        }

        const id = Number(
            registro.servico.id
        );

        if (
            !Number.isSafeInteger(id) ||
            id <= 0
        ) {
            throw new Error(
                "O serviço selecionado não está sincronizado."
            );
        }

        return {
            servicoId: id,
            data: registro.data,
            horario: registro.horario
        };
    }

    // ======================================
    // 5. CONSULTAR SERVIÇO OFICIAL
    // ======================================

    async function buscarServicoAtualizado() {
        const { data, error } = await supabase
            .from("servicos")
            .select(
                "id, nome, preco, duracao, ativo"
            )
            .eq(
                "id",
                agendamento.servicoId
            )
            .eq("ativo", true)
            .maybeSingle();

        if (error) {
            throw error;
        }

        if (!data) {
            throw new Error(
                "Este serviço não está mais disponível."
            );
        }

        const preco = Number(data.preco);
        const duracao = Number(data.duracao);

        if (
            !Number.isFinite(preco) ||
            preco < 0 ||
            !Number.isInteger(duracao) ||
            duracao <= 0
        ) {
            throw new Error(
                "O cadastro deste serviço é inválido."
            );
        }

        return {
            id: data.id,
            nome: data.nome,
            preco,
            duracao
        };
    }

    // ======================================
    // 6. ATUALIZAR RESUMO
    // ======================================

    function atualizarResumo(servico) {
        nomeServico.textContent =
            servico.nome;

        precoServico.textContent =
            formatarMoeda(servico.preco);

        dataAgendamento.textContent =
            formatarDataBR(
                agendamento.data
            );

        horarioAgendamento.textContent =
            agendamento.horario;
    }

    // ======================================
    // 7. VERIFICAR AUTENTICAÇÃO
    // ======================================

    async function verificarClienteAutenticado() {
        const { data, error } =
            await supabase.auth.getUser();

        if (error || !data?.user) {
            throw new Error(
                "SESSAO_EXPIRADA"
            );
        }

        return data.user;
    }

    // ======================================
    // 8. MENSAGEM DE SUCESSO
    // ======================================

    function mostrarSucesso(registro) {
        document.getElementById(
            "mensagemSucesso"
        )?.remove();

        const mensagem =
            document.createElement("section");

        mensagem.id = "mensagemSucesso";
        mensagem.className = "card-resumo";
        mensagem.style.marginTop = "20px";

        const titulo =
            document.createElement("h2");

        titulo.textContent =
            "Agendamento realizado com sucesso!";

        const texto =
            document.createElement("p");

        texto.textContent =
            `Obrigado, ${registro.cliente}! ` +
            "Seu agendamento foi registrado.";

        const detalhes =
            document.createElement("p");

        detalhes.style.marginTop = "12px";

        detalhes.textContent =
            `${registro.servico} — ` +
            `${formatarDataBR(registro.data)} ` +
            `às ${registro.horario}`;

        const protocolo =
            document.createElement("p");

        protocolo.style.marginTop = "12px";

        protocolo.textContent =
            "Protocolo: " + registro.id;

        const aviso =
            document.createElement("p");

        aviso.style.marginTop = "12px";

        aviso.textContent =
            "Guarde as informações do seu agendamento.";

        const botaoInicio =
            document.createElement("a");

        botaoInicio.href =
            "inicio.html";

        botaoInicio.textContent =
            "Voltar ao início";

        botaoInicio.style.display =
            "inline-block";

        botaoInicio.style.marginTop =
            "20px";

        botaoInicio.style.color =
            "#e8b83f";

        mensagem.append(
            titulo,
            texto,
            detalhes,
            protocolo,
            aviso,
            botaoInicio
        );

        btnConfirmar.insertAdjacentElement(
            "afterend",
            mensagem
        );
    }

    // ======================================
    // 9. CONFIRMAR NO SUPABASE
    // ======================================

    async function confirmarAgendamento(evento) {
        if (evento) {
            evento.preventDefault();
        }

        if (
            processando ||
            confirmado ||
            !agendamento ||
            !servicoAtual
        ) {
            return;
        }

        const nome =
            nomeCliente.value.trim();

        const telefone =
            telefoneCliente.value
                .replace(/\D/g, "");

        if (!validarNome(nome)) {
            alert(
                "Digite seu nome completo, incluindo nome e sobrenome."
            );

            nomeCliente.focus();
            return;
        }

        if (!validarTelefone(telefone)) {
            alert(
                "Digite um telefone válido com DDD."
            );

            telefoneCliente.focus();
            return;
        }

        definirCarregamento(true);

        try {
            // Verificar autenticação antes da reserva.
            await verificarClienteAutenticado();

            // Atualizar o serviço antes da reserva.
            servicoAtual =
                await buscarServicoAtualizado();

            atualizarResumo(servicoAtual);

            // O Supabase valida:
            // - usuário autenticado
            // - serviço ativo
            // - preço e duração
            // - expediente
            // - data e horário
            // - conflitos de reservas
            //
            // O cliente_id é preenchido
            // pelo banco de dados.

            const { data: idReserva, error } =
                await supabase.rpc(
                    "criar_agendamento_publico",
                    {
                        p_servico_id:
                            agendamento.servicoId,

                        p_data:
                            agendamento.data,

                        p_horario:
                            agendamento.horario,

                        p_cliente:
                            nome,

                        p_telefone:
                            telefone
                    }
                );

            if (error) {
                throw error;
            }

            if (
                typeof idReserva !== "string" ||
                !idReserva
            ) {
                throw new Error(
                    "O servidor não retornou a confirmação da reserva."
                );
            }

            confirmado = true;

            const registro = {
                id: idReserva,
                cliente: nome,
                telefone,
                servico: servicoAtual.nome,
                preco: servicoAtual.preco,
                duracao: servicoAtual.duracao,
                data: agendamento.data,
                horario: agendamento.horario,
                status: "Confirmado"
            };

            // O Supabase é a fonte oficial.
            // Não salvar em agendamentosConfirmados.

            try {
                localStorage.removeItem(
                    CHAVE_TEMPORARIA
                );
            } catch (erro) {
                console.warn(
                    "Reserva confirmada, mas os dados temporários não foram removidos.",
                    erro
                );
            }

            mostrarSucesso(registro);

            console.log(
                "AGENDAMENTO ONLINE CONFIRMADO:",
                idReserva
            );

        } catch (erro) {
            console.error(
                "Erro ao confirmar agendamento:",
                erro
            );

            const mensagem =
                String(erro?.message || "");

            // Sessão expirada ou inexistente.
            if (mensagem === "SESSAO_EXPIRADA") {
                alert(
                    "Sua sessão expirou. Faça login novamente."
                );

                window.location.href =
                    "../index.html";

                return;
            }

            // Horário reservado por outro cliente.
            const conflito =
                /ocupado|reservado|conflito|overlap|exclusion/i
                    .test(mensagem);

            if (conflito) {
                alert(
                    "Este horário não está mais disponível. Escolha outro."
                );

                window.location.href =
                    "calendario.html";

                return;
            }

            alert(
                "Não foi possível confirmar o agendamento.\n" +
                mensagem
            );

        } finally {
            definirCarregamento(false);
        }
    }

    // ======================================
    // 10. INICIAR CONFIRMAÇÃO
    // ======================================

    async function iniciarConfirmacao() {
        const elementos = [
            nomeServico,
            precoServico,
            dataAgendamento,
            horarioAgendamento,
            nomeCliente,
            telefoneCliente,
            btnConfirmar
        ];

        if (
            elementos.some(
                elemento => !elemento
            )
        ) {
            console.error(
                "Elementos da página de confirmação não encontrados."
            );

            return;
        }

        btnConfirmar.disabled = true;
        btnConfirmar.textContent =
            "Carregando agendamento...";

        try {
            agendamento =
                carregarAgendamentoTemporario();

            // Verificar sessão antes de liberar
            // a confirmação do agendamento.
            await verificarClienteAutenticado();

            servicoAtual =
                await buscarServicoAtualizado();

            atualizarResumo(servicoAtual);

            btnConfirmar.addEventListener(
                "click",
                confirmarAgendamento
            );

            definirCarregamento(false);

            console.log(
                "Confirmação online inicializada!"
            );

        } catch (erro) {
            console.error(
                "Erro ao iniciar confirmação:",
                erro
            );

            btnConfirmar.disabled = true;

            if (
                erro.message === "SESSAO_EXPIRADA"
            ) {
                btnConfirmar.textContent =
                    "Faça login para continuar";

                alert(
                    "Você precisa entrar na sua conta para confirmar o agendamento."
                );

                window.location.replace(
                    "../index.html"
                );

                return;
            }

            btnConfirmar.textContent =
                "Agendamento indisponível";

            alert(
                erro.message +
                " Selecione o serviço novamente."
            );

            window.location.replace(
                "agendar.html"
            );
        }
    }

    iniciarConfirmacao();
})();
