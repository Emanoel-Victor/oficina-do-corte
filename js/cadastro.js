
/* ==========================================
   OFICINA DO CORTE
   CADASTRO DE CLIENTES - SUPABASE
========================================== */

import { supabase } from "./supabase-config.js";

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const $ = (id) => document.getElementById(id);

    const formulario = $("cadastroForm");
    const feedback = $("feedbackCadastro");
    const botao = $("btnCadastrar");

    const nomeInput = $("nome");
    const telefoneInput = $("telefone");
    const emailInput = $("email");
    const senhaInput = $("senha");
    const confirmarSenhaInput = $("confirmarSenha");

    const campos = [
        formulario,
        feedback,
        botao,
        nomeInput,
        telefoneInput,
        emailInput,
        senhaInput,
        confirmarSenhaInput
    ];

    if (campos.some(campo => !campo)) {
        console.error(
            "Cadastro: elementos obrigatórios não encontrados."
        );
        return;
    }

    let processando = false;
    let cadastroConcluido = false;

    // ======================================
    // MENSAGENS
    // ======================================

    function mostrarMensagem(texto, sucesso = false) {
        feedback.textContent = texto;
        feedback.style.color = sucesso
            ? "#77e5a3"
            : "#ff9999";
    }

    function definirCarregamento(ativo) {
        processando = ativo;

        botao.disabled = ativo || cadastroConcluido;

        botao.textContent = cadastroConcluido
            ? "Cadastro realizado!"
            : ativo
                ? "Criando sua conta..."
                : "Criar minha conta";
    }

    // ======================================
    // VALIDAÇÕES
    // ======================================

    function validarNome(nome) {
        const partes = nome
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        return (
            partes.length >= 2 &&
            nome.length >= 5 &&
            nome.length <= 120
        );
    }

    function validarTelefone(telefone) {
        return /^\d{10,11}$/.test(telefone);
    }

    function validarEmail(email) {
        return (
            email.length <= 254 &&
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        );
    }

    function mensagemErroSupabase(erro) {
        const texto = String(
            erro?.message || ""
        );

        if (/already registered|already exists|user already/i.test(texto)) {
            return "Este e-mail já possui uma conta. Tente entrar.";
        }

        if (/password|weak/i.test(texto)) {
            return "A senha não atende aos requisitos de segurança.";
        }

        if (/rate limit|too many requests/i.test(texto)) {
            return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
        }

        if (/email|smtp/i.test(texto)) {
            return "Não foi possível concluir a verificação do e-mail. Tente novamente.";
        }

        return texto || "Não foi possível criar sua conta.";
    }

    // ======================================
    // CADASTRO
    // ======================================

    formulario.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        if (processando || cadastroConcluido) {
            return;
        }

        const nome = nomeInput.value
            .trim()
            .replace(/\s+/g, " ");

        const telefone = telefoneInput.value
            .replace(/\D/g, "");

        const email = emailInput.value
            .trim()
            .toLowerCase();

        const senha = senhaInput.value;
        const confirmarSenha = confirmarSenhaInput.value;

        if (!validarNome(nome)) {
            mostrarMensagem(
                "Informe seu nome completo, incluindo sobrenome."
            );
            nomeInput.focus();
            return;
        }

        if (!validarTelefone(telefone)) {
            mostrarMensagem(
                "Informe um telefone válido com DDD."
            );
            telefoneInput.focus();
            return;
        }

        if (!validarEmail(email) || !emailInput.checkValidity()) {
            mostrarMensagem("Informe um e-mail válido.");
            emailInput.focus();
            return;
        }

        if (senha.length < 8) {
            mostrarMensagem(
                "A senha deve conter pelo menos 8 caracteres."
            );
            senhaInput.focus();
            return;
        }

        if (senha !== confirmarSenha) {
            mostrarMensagem("As senhas não coincidem.");
            confirmarSenhaInput.focus();
            return;
        }

        definirCarregamento(true);

        mostrarMensagem(
            "Aguarde, estamos criando sua conta...",
            true
        );

        try {
            const { data, error } =
                await supabase.auth.signUp({
                    email,
                    password: senha,
                    options: {
                        data: {
                            nome,
                            telefone
                        }
                    }
                });

            if (error) {
                throw error;
            }

            if (!data?.user) {
                throw new Error(
                    "O servidor não confirmou a solicitação de cadastro."
                );
            }

            // O Supabase pode retornar um usuário
            // ofuscado para e-mails já cadastrados.
            // Não devemos afirmar que uma nova conta
            // foi criada apenas porque houve retorno.

            const usuarioOfuscado =
                Array.isArray(data.user.identities) &&
                data.user.identities.length === 0;

            if (usuarioOfuscado) {
                mostrarMensagem(
                    "Se este e-mail puder ser cadastrado, " +
                    "você receberá as instruções de confirmação. " +
                    "Caso já tenha uma conta, utilize a página de login.",
                    true
                );

                senhaInput.value = "";
                confirmarSenhaInput.value = "";
                return;
            }

            cadastroConcluido = true;

            senhaInput.value = "";
            confirmarSenhaInput.value = "";

            if (data.session) {
                mostrarMensagem(
                    "Conta criada com sucesso! Abrindo sua área...",
                    true
                );

                window.location.replace("inicio.html");
                return;
            }

            mostrarMensagem(
                "Solicitação de cadastro recebida! " +
                "Verifique seu e-mail para confirmar a conta. " +
                "Depois, volte à página de login.",
                true
            );

            // Sem sessão, não redirecionamos
            // automaticamente: o cliente precisa
            // concluir a confirmação por e-mail.

        } catch (erro) {
            console.error("Erro no cadastro:", erro);

            mostrarMensagem(
                mensagemErroSupabase(erro)
            );

        } finally {
            definirCarregamento(false);
        }
    });

    console.log(
        "Oficina do Corte: cadastro inicializado."
    );
});
