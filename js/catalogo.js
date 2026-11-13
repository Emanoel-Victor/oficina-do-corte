
import { supabase } from "./supabase-config.js";

console.log("CATÁLOGO DE SERVIÇOS CARREGADO!");

// ==========================================
// ELEMENTOS DA PÁGINA
// ==========================================

const listaCatalogo =
    document.getElementById("listaCatalogo");

// ==========================================
// FORMATAÇÃO DE PREÇOS
// ==========================================

function formatarMoeda(valor) {
    return Number(valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

// ==========================================
// ÍCONES DOS SERVIÇOS
// ==========================================

function obterIcone(nome) {
    const texto = nome.toLowerCase();

    if (texto.includes("barba")) return "🧔";
    if (texto.includes("pigment")) return "🎨";
    if (texto.includes("luzes")) return "✨";
    if (texto.includes("platinado")) return "✨";
    if (texto.includes("alisamento")) return "💈";
    if (texto.includes("hidrata")) return "💧";
    if (texto.includes("sobrancelha")) return "✦";

    return "✂";
}

// ==========================================
// BUSCAR SERVIÇOS NO SUPABASE
// ==========================================

async function buscarServicos() {
    const { data, error } = await supabase
        .from("servicos")
        .select("id, nome, preco, duracao, ativo")
        .eq("ativo", true)
        .order("nome", { ascending: true });

    if (error) {
        console.error(
            "Erro ao consultar serviços:",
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
// CRIAR CARTÃO DE SERVIÇO
// ==========================================

function criarCartao(servico) {
    const cartao = document.createElement("article");
    cartao.className = "cartao-servico";

    const icone = document.createElement("div");
    icone.className = "servico-icone";
    icone.textContent = obterIcone(servico.nome);

    const titulo = document.createElement("h2");
    titulo.textContent = servico.nome;

    const duracao = document.createElement("p");
    duracao.className = "servico-duracao";

    const minutos = Number(servico.duracao);

    duracao.textContent =
        Number.isFinite(minutos) && minutos > 0
            ? `Duração estimada: ${minutos} minutos`
            : "Duração a confirmar";

    const preco = document.createElement("div");
    preco.className = "servico-preco";
    preco.textContent = formatarMoeda(servico.preco);

    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "botao-agendar";
    botao.textContent = "Agendar serviço";

    botao.addEventListener("click", function() {
        const selecionado = {
            id: servico.id,
            nome: servico.nome,
            preco: Number(servico.preco),
            duracao: minutos > 0 ? minutos : null,
            icone: obterIcone(servico.nome)
        };

        localStorage.setItem(
            "servicoSelecionado",
            JSON.stringify(selecionado)
        );

        window.location.href = "calendario.html";
    });

    cartao.appendChild(icone);
    cartao.appendChild(titulo);
    cartao.appendChild(duracao);
    cartao.appendChild(preco);
    cartao.appendChild(botao);

    return cartao;
}

// ==========================================
// CARREGAR CATÁLOGO
// ==========================================

async function carregarCatalogo() {
    if (!listaCatalogo) {
        console.error(
            "Elemento listaCatalogo não encontrado."
        );
        return;
    }

    listaCatalogo.replaceChildren();

    const carregando = document.createElement("p");
    carregando.className = "mensagem-vazia";
    carregando.textContent = "Carregando serviços...";

    listaCatalogo.appendChild(carregando);

    try {
        const servicos = await buscarServicos();

        listaCatalogo.replaceChildren();

        if (servicos.length === 0) {
            const mensagem = document.createElement("p");
            mensagem.className = "mensagem-vazia";
            mensagem.textContent =
                "Nenhum serviço disponível no momento.";

            listaCatalogo.appendChild(mensagem);
            return;
        }

        servicos.forEach(function(servico) {
            listaCatalogo.appendChild(
                criarCartao(servico)
            );
        });

        console.log(
            "Serviços carregados:",
            servicos.length
        );

    } catch (erro) {
        console.error(
            "Erro ao carregar catálogo:",
            erro
        );

        listaCatalogo.replaceChildren();

        const mensagem = document.createElement("p");
        mensagem.className = "mensagem-vazia";
        mensagem.textContent =
            "Não foi possível carregar os serviços.";

        listaCatalogo.appendChild(mensagem);
    }
}

// ==========================================
// INICIALIZAÇÃO
// ==========================================

carregarCatalogo();
