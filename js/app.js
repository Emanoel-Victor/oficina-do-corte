
/* ==========================================
   OFICINA DO CORTE
   LOGIN PRINCIPAL - SUPABASE
   CLIENTE E PROPRIETÁRIO
========================================== */

import { supabase } from "./supabase-config.js";

document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const $ = (id) => document.getElementById(id);

    const loginForm = $("loginForm");
    const emailInput = $("email");
    const passwordInput = $("password");
    const togglePassword = $("togglePassword");
    const feedback = $("feedback");
    const forgotPassword = $("forgotPassword");
    const createAccount = $("createAccount");

    if (
        !loginForm ||
        !emailInput ||
        !passwordInput ||
        !togglePassword ||
        !feedback
    ) {
        console.error(
            "Login: elementos obrigatórios não encontrados."
        );
        return;
    }

    const submitButton = loginForm.querySelector(
        'button[type="submit"]'
    );

    if (!submitButton) {
        console.error("Botão de login não encontrado.");
        return;
    }

    let processando = false;
    let verificandoSessao = true;
    let redirecionando = false;

    // ======================================
    // MENSAGENS
    // ======================================

    function mostrarMensagem(texto, sucesso = false) {
        feedback.textContent = texto;
        feedback.style.color = sucesso
            ? "#77e5a3"
            : "#ff9999";
    }

    function bloquearFormulario(bloquear) {
        submitButton.disabled = bloquear;

        submitButton.textContent = bloquear
            ? "Aguarde..."
            : "Entrar";
    }

    // ======================================
    // MOSTRAR / OCULTAR SENHA
    // ======================================

    togglePassword.addEventListener("click", () => {
        const mostrar = passwordInput.type === "password";

        passwordInput.type = mostrar
            ? "text"
            : "password";

        togglePassword.textContent = mostrar
            ? "Ocultar"
            : "Mostrar";

        togglePassword.setAttribute(
            "aria-label",
            mostrar ? "Ocultar senha" : "Mostrar senha"
        );
    });

    // ======================================
    // VERIFICAR PROPRIETÁRIO
    // ======================================

    async function verificarProprietario(userId) {
        const { data, error } = await supabase
            .from("proprietarios")
            .select("user_id")
            .eq("user_id", userId)
            .maybeSingle();

        if (error) {
            throw error;
        }

        return Boolean(data);
    }

    // ======================================
    // DIRECIONAR USUÁRIO
    // ======================================

    async function direcionarUsuario(usuario) {
        if (redirecionando) return;

        const proprietario = await verificarProprietario(
            usuario.id
        );

        redirecionando = true;

        const destino = proprietario
            ? "pages/dashboard.html"
            : "pages/inicio.html";

        window.location.replace(destino);
    }

    // ======================================
    // LOGIN
    // ======================================

    loginForm.addEventListener("submit", async (evento) => {
        evento.preventDefault();

        if (
            processando ||
            verificandoSessao ||
            redirecionando
        ) {
            return;
        }

        const email = emailInput.value.trim();
        const senha = passwordInput.value;

        if (!emailInput.checkValidity()) {
            mostrarMensagem("Informe um e-mail válido.");
            emailInput.focus();
            return;
        }

        if (!senha) {
            mostrarMensagem("Informe sua senha.");
            passwordInput.focus();
            return;
        }

        processando = true;
        bloquearFormulario(true);

        mostrarMensagem(
            "Verificando suas credenciais...",
            true
        );

        try {
            const { data, error } =
                await supabase.auth.signInWithPassword({
                    email,
                    password: senha
                });

            if (error || !data?.user) {
                mostrarMensagem(
                    "E-mail ou senha inválidos, ou conta não confirmada."
                );
                return;
            }

            passwordInput.value = "";

            mostrarMensagem(
                "Login realizado! Abrindo sua conta...",
                true
            );

            await direcionarUsuario(data.user);

        } catch (erro) {
            console.error("Erro no login:", erro);

            mostrarMensagem(
                "Não foi possível concluir o acesso. " +
                "Verifique sua conexão e tente novamente."
            );

        } finally {
            processando = false;

            if (!redirecionando) {
                bloquearFormulario(false);
            }
        }
    });

    // ======================================
    // VERIFICAR SESSÃO EXISTENTE
    // ======================================

    async function verificarSessao() {
        bloquearFormulario(true);

        try {
            const { data, error } =
                await supabase.auth.getUser();

            if (error || !data?.user) {
                return;
            }

            mostrarMensagem(
                "Sessão encontrada. Abrindo sua conta...",
                true
            );

            await direcionarUsuario(data.user);

        } catch (erro) {
            console.error(
                "Erro ao verificar sessão:",
                erro
            );

            mostrarMensagem(
                "Não foi possível verificar a sessão. " +
                "Você pode tentar entrar novamente."
            );

        } finally {
            verificandoSessao = false;

            if (!redirecionando) {
                bloquearFormulario(false);
            }
        }
    }

    // ======================================
    // RECUPERAÇÃO DE SENHA
    // ======================================

    forgotPassword?.addEventListener(
        "click",
        (evento) => {
            evento.preventDefault();

            mostrarMensagem(
                "A recuperação de senha ainda não está disponível."
            );
        }
    );

    // ======================================
    // CADASTRO DE CLIENTE
    // ======================================

    if (createAccount) {
        createAccount.setAttribute(
            "href",
            "pages/cadastro.html"
        );
    }

    // ======================================
    // INICIALIZAÇÃO
    // ======================================

    verificarSessao();

    console.log(
        "Oficina do Corte: login principal inicializado."
    );
});
