
console.log("CATÁLOGO DE SERVIÇOS CARREGADO!");

const CHAVE_CATALOGO = "servicosOficinaDoCorte";
const listaCatalogo = document.getElementById("listaCatalogo");

function formatarMoeda(valor) {
    return Number(valor).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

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

function buscarServicos() {
    const dados = localStorage.getItem(CHAVE_CATALOGO);

    if (!dados) {
        throw new Error("Nenhum serviço cadastrado.");
    }

    const servicos = JSON.parse(dados);

    if (!Array.isArray(servicos)) {
        throw new Error("Cadastro de serviços inválido.");
    }

    return servicos.filter(function(servico) {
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

function carregarCatalogo() {
    listaCatalogo.replaceChildren();

    try {
        const servicos = buscarServicos();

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

    } catch (erro) {
        console.error(erro);

        const mensagem = document.createElement("p");
        mensagem.className = "mensagem-vazia";
        mensagem.textContent =
            "Não foi possível carregar os serviços.";

        listaCatalogo.appendChild(mensagem);
    }
}

carregarCatalogo();
