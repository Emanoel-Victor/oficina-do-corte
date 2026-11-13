
/* ==========================================
   OFICINA DO CORTE
   PROTEÇÃO DO PAINEL ADMINISTRATIVO

   SUPABASE AUTH + NAVEGAÇÃO DINÂMICA
   LOGOUT NA PÁGINA CONFIGURAÇÕES
========================================== */

import { supabase } from "./supabase-config.js";

console.log("Proteção administrativa iniciada.");

const CLASSE_VERIFICACAO = "verificando-acesso";

let acessoAutorizado = false;
let verificacaoEmAndamento = null;
let saidaEmAndamento = false;

/* ======================================
   1. REDIRECIONAMENTO
====================================== */

function voltarAoLogin() {
    if (
        !window.location.pathname.endsWith(
            "/login.html"
        )
    ) {
        window.location.replace("login.html");
    }
}

/* ======================================
   2. CONTROLAR VISIBILIDADE
====================================== */

function liberarInterface() {
    document.documentElement.classList.remove(
        CLASSE_VERIFICACAO
    );
}

function bloquearInterface() {
    document.documentElement.classList.add(
        CLASSE_VERIFICACAO
    );
}

/* ======================================
   3. VERIFICAR AUTORIZAÇÃO
====================================== */

async function verificarAcesso() {
    if (verificacaoEmAndamento) {
        return verificacaoEmAndamento;
    }

    verificacaoEmAndamento =
        executarVerificacao();

    try {
        return await verificacaoEmAndamento;
    } finally {
        verificacaoEmAndamento = null;
    }
}

async function executarVerificacao() {
    bloquearInterface();

    try {
        const {
            data: usuario,
            error: erroUsuario
        } = await supabase.auth.getUser();

        if (erroUsuario || !usuario?.user) {
            acessoAutorizado = false;
            voltarAoLogin();
            return false;
        }

        const {
            data: proprietario,
            error: erroPermissao
        } = await supabase
            .from("proprietarios")
            .select("user_id")
            .eq("user_id", usuario.user.id)
            .maybeSingle();

        if (erroPermissao) {
            throw erroPermissao;
        }

        if (!proprietario) {
            acessoAutorizado = false;

            const { error: erroSaida } =
                await supabase.auth.signOut();

            if (erroSaida) {
                console.error(
                    "Erro ao encerrar sessão não autorizada:",
                    erroSaida
                );
            }

            voltarAoLogin();
            return false;
        }

        acessoAutorizado = true;
        liberarInterface();

        console.log(
            "Proprietário autenticado e autorizado."
        );

        return true;

    } catch (erro) {
        acessoAutorizado = false;

        console.error(
            "Erro na verificação administrativa:",
            erro
        );

        voltarAoLogin();
        return false;
    }
}

/* ======================================
   4. ENCERRAR SESSÃO
====================================== */

async function encerrarSessao(botao) {
    if (
        !acessoAutorizado ||
        saidaEmAndamento
    ) {
        return;
    }

    saidaEmAndamento = true;

    const textoOriginal =
        botao.textContent;

    botao.disabled = true;
    botao.textContent = "Saindo...";

    try {
        bloquearInterface();

        const { error } =
            await supabase.auth.signOut();

        if (error) {
            throw error;
        }

        acessoAutorizado = false;
        voltarAoLogin();

    } catch (erro) {
        console.error(
            "Erro ao encerrar sessão:",
            erro
        );

        liberarInterface();

        alert(
            "Não foi possível sair da conta. " +
            "Tente novamente."
        );

        botao.disabled = false;
        botao.textContent = textoOriginal;

    } finally {
        saidaEmAndamento = false;
    }
}

/* ======================================
   5. EVENTO GLOBAL DE LOGOUT

   Funciona mesmo quando o botão
   é inserido pela navegação dinâmica.
====================================== */

document.addEventListener(
    "click",
    evento => {
        const alvo = evento.target;

        if (!(alvo instanceof Element)) {
            return;
        }

        const botao = alvo.closest(
            "#btnSairAdmin"
        );

        if (!botao) {
            return;
        }

        evento.preventDefault();

        void encerrarSessao(botao);
    }
);

/* ======================================
   6. ATUALIZAÇÃO DE SESSÃO
====================================== */

window.addEventListener(
    "pageshow",
    evento => {
        if (evento.persisted) {
            void verificarAcesso();
        }
    }
);

/* ======================================
   7. INICIAR PROTEÇÃO
====================================== */

void verificarAcesso();
