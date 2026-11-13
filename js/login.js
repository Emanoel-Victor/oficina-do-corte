
import { supabase } from "./supabase-config.js";

// ==========================================
// OFICINA DO CORTE - LOGIN DO PROPRIETÁRIO
// ==========================================

const formLogin = document.getElementById("formLogin");
const email = document.getElementById("email");
const senha = document.getElementById("senha");
const mostrarSenha = document.getElementById("mostrarSenha");
const mensagemLogin = document.getElementById("mensagemLogin");
const btnEntrar = document.getElementById("btnEntrar");

function mensagem(texto, sucesso = false) {
    mensagemLogin.textContent = texto;
    mensagemLogin.style.color = sucesso
        ? "#77e5a3"
        : "#ff9999";
}

// MOSTRAR / OCULTAR SENHA

mostrarSenha.addEventListener("click", () => {
    const mostrar = senha.type === "password";

    senha.type = mostrar ? "text" : "password";
    mostrarSenha.textContent = mostrar
        ? "Ocultar"
        : "Mostrar";
});

// VERIFICAR AUTORIZAÇÃO DO PROPRIETÁRIO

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

// LOGIN

formLogin.addEventListener("submit", async evento => {
    evento.preventDefault();

    btnEntrar.disabled = true;
    btnEntrar.textContent = "Entrando...";

    try {
        const { data, error } =
            await supabase.auth.signInWithPassword({
                email: email.value.trim(),
                password: senha.value
            });

        if (error || !data.user) {
            mensagem(
                "E-mail ou senha inválidos, ou conta não confirmada."
            );
            return;
        }

        const autorizado =
            await verificarProprietario(data.user.id);

        if (!autorizado) {
            await supabase.auth.signOut();

            mensagem(
                "Este usuário não tem autorização administrativa."
            );
            return;
        }

        senha.value = "";

        mensagem(
            "Login realizado! Abrindo o painel...",
            true
        );

        window.location.replace("dashboard.html");

    } catch (erro) {
        console.error("Erro no login:", erro);

        mensagem(
            "Erro ao conectar ao Supabase. " +
            "Verifique a configuração e tente novamente."
        );

    } finally {
        btnEntrar.disabled = false;
        btnEntrar.textContent = "Entrar no painel";
    }
});

// VERIFICAR SESSÃO EXISTENTE

async function verificarSessao() {
    try {
        const { data, error } =
            await supabase.auth.getUser();

        if (error || !data.user) return;

        const autorizado =
            await verificarProprietario(data.user.id);

        if (autorizado) {
            window.location.replace("dashboard.html");
        } else {
            await supabase.auth.signOut();
        }

    } catch (erro) {
        console.error("Erro ao verificar sessão:", erro);
    }
}

verificarSessao();
