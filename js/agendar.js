
import { supabase } from "./supabase-config.js";

console.log("MÓDULO DE AGENDAMENTO CARREGADO!");

// ==========================================
// OFICINA DO CORTE
// ETAPA 1 - ESCOLHA DO SERVIÇO
// ==========================================

const CHAVE_SELECIONADO = "servicoSelecionado";

const lista = document.getElementById("listaServicos");
const resumo = document.getElementById("resumo");
const btnProximo = document.getElementById("btnProximo");

let servicoSelecionado = null;
let carregando = false;

// ==========================================
// 1. ÍCONES DOS SERVIÇOS
// ==========================================

function obterIcone(nome) {
    const nomeNormalizado = String(nome)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

    if (nomeNormalizado.includes("barba")) return "🧔";
    if (nomeNormalizado.includes("pigmentacao")) return "🎨";
    if (nomeNormalizado.includes("luzes")) return "✨";
    if (nomeNormalizado.includes("platinado")) return "✨";
    if (nomeNormalizado.includes("alisamento")) return "💈";
    if (nomeNormalizado.includes("hidratacao")) return "💧";
    if (nomeNormalizado.includes("sobrancelha")) return "✦";

    return "✂";
}

// ==========================================
// 2. FORMATAÇÃO
// ==========================================

function formatarMoeda(valor) {
    return Number(valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

// ==========================================
// 3. BUSCAR SERVIÇOS NO SUPABASE
// ==========================================

async function buscarServicos() {
    const { data, error } = await supabase
        .from("servicos")
        .select("id, nome, preco, duracao, ativo")
        .eq("ativo", true)
        .order("id", { ascending: true });

    if (error) {
        console.error(
            "Erro ao consultar serviços no Supabase:",
            error
        );

        throw new Error(
            "Não foi possível consultar os serviços."
        );
    }

    if (!Array.isArray(data)) {
        throw new Error(
            "Resposta inválida do Supabase."
        );
    }

    return data.filter(function(servico) {
        return (
            servico &&
            servico.ativo === true &&
            typeof servico.nome === "string" &&
            servico.nome.trim() !== "" &&
            Number.isFinite(Number(servico.preco)) &&
            Number(servico.preco) >= 0
        );
    });
}

// ==========================================
// 4. SELECIONAR SERVIÇO
// ==========================================

function selecionarServico(servico, cartao) {
    if (carregando) {
        return;
    }

    document.querySelectorAll(".servico").forEach(function(item) {
        item.classList.remove("selecionado");

        const indicador = item.querySelector(".selecionado-icon");

        if (indicador) {
            indicador.textContent = "○";
        }
    });

    cartao.classList.add("selecionado");

    const indicador = cartao.querySelector(".selecionado-icon");

    if (indicador) {
        indicador.textContent = "●";
    }

    servicoSelecionado = servico;

    resumo.textContent =
        servico.nome + " • " + formatarMoeda(servico.preco);

    btnProximo.disabled = false;
}

// ==========================================
// 5. MOSTRAR SERVIÇOS NA TELA
// ==========================================

async function renderizarServicos() {
    lista.replaceChildren();

    servicoSelecionado = null;
    btnProximo.disabled = true;
    resumo.textContent = "Nenhum serviço selecionado";

    const mensagemCarregando = document.createElement("p");
    mensagemCarregando.textContent = "Carregando serviços...";

    lista.appendChild(mensagemCarregando);

    let servicos;

    try {
        servicos = await buscarServicos();

    } catch (erro) {
        console.error("Erro ao carregar serviços:", erro);

        lista.replaceChildren();

        const mensagem = document.createElement("p");
        mensagem.textContent =
            "Não foi possível carregar os serviços. " +
            "Tente atualizar a página.";

        lista.appendChild(mensagem);
        return;
    }

    lista.replaceChildren();

    if (servicos.length === 0) {
        const mensagem = document.createElement("p");
        mensagem.textContent =
            "Nenhum serviço disponível para agendamento.";

        lista.appendChild(mensagem);
        return;
    }

    servicos.forEach(function(registro) {
        const duracao = Number(registro.duracao);

        const servico = {
            id: registro.id,
            nome: registro.nome.trim(),
            preco: Number(registro.preco),
            duracao:
                Number.isFinite(duracao) && duracao > 0
                    ? duracao
                    : null,
            icone: obterIcone(registro.nome)
        };

        const cartao = document.createElement("div");
        cartao.className = "servico";

        const icone = document.createElement("div");
        icone.className = "servico-icone";
        icone.textContent = servico.icone;

        const informacoes = document.createElement("div");
        informacoes.className = "servico-info";

        const titulo = document.createElement("h3");
        titulo.textContent = servico.nome;

        const descricao = document.createElement("p");
        descricao.textContent = servico.duracao
            ? `Duração estimada: ${servico.duracao} minutos`
            : "Duração a confirmar";

        informacoes.appendChild(titulo);
        informacoes.appendChild(descricao);

        const preco = document.createElement("div");
        preco.className = "servico-preco";
        preco.textContent = formatarMoeda(servico.preco);

        const indicador = document.createElement("div");
        indicador.className = "selecionado-icon";
        indicador.textContent = "○";

        cartao.appendChild(icone);
        cartao.appendChild(informacoes);
        cartao.appendChild(preco);
        cartao.appendChild(indicador);

        cartao.addEventListener("click", function() {
            selecionarServico(servico, cartao);
        });

        lista.appendChild(cartao);
    });

    console.log(
        "Serviços disponíveis para agendamento:",
        servicos.length
    );
}

// ==========================================
// 6. AVANÇAR PARA O CALENDÁRIO
// ==========================================

btnProximo.addEventListener("click", async function() {
    if (!servicoSelecionado || carregando) {
        return;
    }

    carregando = true;
    btnProximo.disabled = true;

    try {
        // Consulta novamente o Supabase para
        // verificar se o serviço continua ativo.
        const { data: registroAtual, error } = await supabase
            .from("servicos")
            .select("id, nome, preco, duracao, ativo")
            .eq("id", servicoSelecionado.id)
            .eq("ativo", true)
            .maybeSingle();

        if (error) {
            throw error;
        }

        if (!registroAtual) {
            alert(
                "Este serviço não está mais disponível. " +
                "Selecione outro serviço."
            );

            servicoSelecionado = null;

            await renderizarServicos();
            return;
        }

        const duracao = Number(registroAtual.duracao);

        const servicoAtualizado = {
            id: registroAtual.id,
            nome: registroAtual.nome,
            preco: Number(registroAtual.preco),
            duracao:
                Number.isFinite(duracao) && duracao > 0
                    ? duracao
                    : null,
            icone: obterIcone(registroAtual.nome)
        };

        // O localStorage continua sendo usado
        // somente para guardar a seleção.
        localStorage.setItem(
            CHAVE_SELECIONADO,
            JSON.stringify(servicoAtualizado)
        );

        window.location.href = "calendario.html";

    } catch (erro) {
        console.error(
            "Erro ao continuar agendamento:",
            erro
        );

        alert(
            "Não foi possível continuar. " +
            "Verifique sua conexão e tente novamente."
        );

    } finally {
        carregando = false;

        if (servicoSelecionado) {
            btnProximo.disabled = false;
        }
    }
});

// ==========================================
// 7. INICIALIZAR
// ==========================================

btnProximo.disabled = true;
renderizarServicos();
