
/* ==========================================
   OFICINA DO CORTE
   PERFIL DO CLIENTE

   AUTENTICAÇÃO + EDIÇÃO DE PERFIL
   SUPABASE
========================================== */

import { supabase } from "./supabase-config.js";

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    // ======================================
    // ELEMENTOS
    // ======================================

    const $ = id => document.getElementById(id);

    const form = $("formPerfil");

    const nome = $("nome");
    const telefone = $("telefone");
    const email = $("email");

    const btnSalvar = $("btnSalvar");
    const btnSair = $("btnSair");

    const mensagem = $("mensagemPerfil");

    const nomeExibicao = $("nomeExibicao");
    const emailExibicao = $("emailExibicao");

    const avatarTopo = $("avatarTopo");
    const avatarPerfil = $("avatarPerfil");

    // ======================================
    // VERIFICAR ELEMENTOS OBRIGATÓRIOS
    // ======================================

    const obrigatorios = [
        form,
        nome,
        telefone,
        email,
        btnSalvar,
        btnSair,
        mensagem
    ];

    if (obrigatorios.some(elemento => !elemento)) {
        console.error(
            "Perfil: elementos obrigatórios não encontrados."
        );
        return;
    }

    // ======================================
    // ESTADO DA PÁGINA
    // ======================================

    let usuarioAtual = null;
    let salvando = false;
    let carregando = false;
    let saindo = false;

    let paginaAutorizada = false;

    // ======================================
    // MENSAGENS
    // ======================================

    function mostrarMensagem(texto, tipo = "") {
        mensagem.textContent = texto;

        mensagem.className = tipo
            ? `mensagem ${tipo}`
            : "mensagem";
    }

    // ======================================
    // CONTROLE DOS BOTÕES
    // ======================================

    function atualizarBotoes() {
        const ocupado =
            carregando || salvando || saindo;

        btnSalvar.disabled =
            ocupado || !paginaAutorizada;

        btnSair.disabled = ocupado;

        btnSalvar.textContent = salvando
            ? "Salvando..."
            : "Salvar alterações";

        btnSair.textContent = saindo
            ? "Saindo..."
            : "Sair da conta";
    }

    // ======================================
    // INICIAIS DO CLIENTE
    // ======================================

    function obterIniciais(valor) {
        const partes = String(valor || "")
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

    // ======================================
    // FORMATAR TELEFONE
    // ======================================

    function formatarTelefone(valor) {
        const numeros = String(valor || "")
            .replace(/\D/g, "")
            .slice(0, 11);

        if (numeros.length === 11) {
            return numeros.replace(
                /^(\d{2})(\d{5})(\d{4})$/,
                "($1) $2-$3"
            );
        }

        if (numeros.length === 10) {
            return numeros.replace(
                /^(\d{2})(\d{4})(\d{4})$/,
                "($1) $2-$3"
            );
        }

        return numeros;
    }

    // ======================================
    // ATUALIZAR IDENTIDADE VISUAL
    // ======================================

    function atualizarIdentidade(nomeCompleto) {
        const nomeLimpo =
            String(nomeCompleto || "").trim();

        const nomeFinal =
            nomeLimpo || "Cliente";

        const iniciais =
            obterIniciais(nomeFinal);

        if (nomeExibicao) {
            nomeExibicao.textContent =
                nomeFinal;
        }

        if (avatarTopo) {
            avatarTopo.textContent =
                iniciais;
        }

        if (avatarPerfil) {
            avatarPerfil.textContent =
                iniciais;
        }
    }

    // ======================================
    // VALIDAR NOME
    // ======================================

    function validarNome(nomeCompleto) {
        const partes = nomeCompleto
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        return (
            nomeCompleto.length >= 5 &&
            nomeCompleto.length <= 120 &&
            partes.length >= 2
        );
    }

    // ======================================
    // VALIDAR TELEFONE
    // ======================================

    function validarTelefone(valor) {
        return /^\d{10,11}$/.test(valor);
    }

    // ======================================
    // VERIFICAR ACESSO
    // ======================================

    async function verificarAcesso() {
        const { data, error } =
            await supabase.auth.getUser();

        if (error || !data?.user) {
            paginaAutorizada = false;
            usuarioAtual = null;

            window.location.replace(
                "../index.html"
            );

            return null;
        }

        const usuario = data.user;

        // Proprietário não deve acessar
        // a área de perfil do cliente.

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
            usuarioAtual = null;

            window.location.replace(
                "dashboard.html"
            );

            return null;
        }

        usuarioAtual = usuario;
        paginaAutorizada = true;

        return usuario;
    }

    // ======================================
    // PREENCHER FORMULÁRIO
    // ======================================

    function preencherPerfil(usuario) {
        const metadados =
            usuario.user_metadata || {};

        const nomeAtual =
            metadados.nome ||
            metadados.full_name ||
            usuario.email?.split("@")[0] ||
            "";

        const telefoneAtual =
            metadados.telefone ||
            metadados.phone ||
            usuario.phone ||
            "";

        nome.value = nomeAtual;

        telefone.value =
            formatarTelefone(telefoneAtual);

        email.value =
            usuario.email || "";

        if (emailExibicao) {
            emailExibicao.textContent =
                usuario.email || "";
        }

        atualizarIdentidade(nomeAtual);
    }

    // ======================================
    // CARREGAR PERFIL
    // ======================================

    async function carregarPerfil() {
        if (carregando || salvando || saindo) {
            return;
        }

        carregando = true;
        paginaAutorizada = false;

        atualizarBotoes();

        mostrarMensagem(
            "Carregando seus dados..."
        );

        try {
            const usuario =
                await verificarAcesso();

            if (!usuario) {
                return;
            }

            preencherPerfil(usuario);

            mostrarMensagem("");

            console.log(
                "Oficina do Corte: perfil carregado."
            );

        } catch (erro) {
            console.error(
                "Erro ao carregar perfil:",
                erro
            );

            paginaAutorizada = false;

            mostrarMensagem(
                "Não foi possível carregar seu perfil. " +
                "Atualize a página e tente novamente.",
                "erro"
            );

        } finally {
            carregando = false;
            atualizarBotoes();
        }
    }

    // ======================================
    // SALVAR ALTERAÇÕES
    // ======================================

    form.addEventListener(
        "submit",
        async evento => {
            evento.preventDefault();

            if (
                !usuarioAtual ||
                !paginaAutorizada ||
                salvando ||
                carregando ||
                saindo
            ) {
                return;
            }

            const nomeNovo = nome.value
                .trim()
                .replace(/\s+/g, " ");

            const telefoneNovo =
                telefone.value.replace(/\D/g, "");

            // ==================================
            // VALIDAR DADOS
            // ==================================

            if (!validarNome(nomeNovo)) {
                mostrarMensagem(
                    "Informe seu nome e sobrenome.",
                    "erro"
                );

                nome.focus();
                return;
            }

            if (!validarTelefone(telefoneNovo)) {
                mostrarMensagem(
                    "Informe um telefone válido com DDD.",
                    "erro"
                );

                telefone.focus();
                return;
            }

            salvando = true;
            atualizarBotoes();

            mostrarMensagem(
                "Salvando alterações..."
            );

            try {
                // Atualiza apenas os metadados
                // do usuário autenticado.

                const { data, error } =
                    await supabase.auth.updateUser({
                        data: {
                            nome: nomeNovo,
                            telefone: telefoneNovo
                        }
                    });

                if (error) {
                    throw error;
                }

                if (!data?.user) {
                    throw new Error(
                        "O servidor não confirmou a atualização."
                    );
                }

                usuarioAtual = data.user;

                nome.value = nomeNovo;

                telefone.value =
                    formatarTelefone(telefoneNovo);

                atualizarIdentidade(nomeNovo);

                mostrarMensagem(
                    "Perfil atualizado com sucesso!",
                    "sucesso"
                );

                console.log(
                    "Oficina do Corte: perfil atualizado."
                );

            } catch (erro) {
                console.error(
                    "Erro ao salvar perfil:",
                    erro
                );

                mostrarMensagem(
                    "Não foi possível salvar as alterações. " +
                    "Tente novamente.",
                    "erro"
                );

            } finally {
                salvando = false;
                atualizarBotoes();
            }
        }
    );

    // ======================================
    // SAIR DA CONTA
    // ======================================

    btnSair.addEventListener(
        "click",
        async () => {
            if (
                salvando ||
                carregando ||
                saindo
            ) {
                return;
            }

            saindo = true;
            atualizarBotoes();

            mostrarMensagem(
                "Encerrando sua sessão..."
            );

            try {
                const { error } =
                    await supabase.auth.signOut();

                if (error) {
                    throw error;
                }

                paginaAutorizada = false;
                usuarioAtual = null;

                window.location.replace(
                    "../index.html"
                );

            } catch (erro) {
                console.error(
                    "Erro ao sair da conta:",
                    erro
                );

                mostrarMensagem(
                    "Não foi possível encerrar sua sessão. " +
                    "Tente novamente.",
                    "erro"
                );

            } finally {
                saindo = false;
                atualizarBotoes();
            }
        }
    );

    // ======================================
    // ATUALIZAR AO RETORNAR À PÁGINA
    // ======================================

    window.addEventListener(
        "pageshow",
        evento => {
            if (
                evento.persisted &&
                !carregando &&
                !salvando &&
                !saindo
            ) {
                carregarPerfil();
            }
        }
    );

    // ======================================
    // INICIALIZAÇÃO
    // ======================================

    atualizarBotoes();
    carregarPerfil();
});
