
console.log("MÓDULO DE AGENDAMENTO CARREGADO!");

// ==========================================
// OFICINA DO CORTE
// ETAPA 1 - ESCOLHA DO SERVIÇO
// ==========================================

const CHAVE_SERVICOS = "servicosOficinaDoCorte";
const CHAVE_SELECIONADO = "servicoSelecionado";

const lista = document.getElementById("listaServicos");
const resumo = document.getElementById("resumo");
const btnProximo = document.getElementById("btnProximo");

let servicoSelecionado = null;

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
// 3. CARREGAR SERVIÇOS DO PAINEL
// ==========================================

function buscarServicos() {
    const dadosSalvos = localStorage.getItem(CHAVE_SERVICOS);

    if (!dadosSalvos) {
        throw new Error(
            "Nenhum serviço cadastrado. Acesse o painel Serviços."
        );
    }

    const registros = JSON.parse(dadosSalvos);

    if (!Array.isArray(registros)) {
        throw new Error("Cadastro de serviços inválido.");
    }

    return registros.filter(function(servico) {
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
    document.querySelectorAll(".servico").forEach(function(item) {
        item.classList.remove("selecionado");

        const indicador = item.querySelector(".selecionado-icon");

        if (indicador) {
            indicador.textContent = "○";
        }
    });

    cartao.classList.add("selecionado");
    cartao.querySelector(".selecionado-icon").textContent = "●";

    servicoSelecionado = servico;

    resumo.textContent =
        servico.nome + " • " + formatarMoeda(servico.preco);

    btnProximo.disabled = false;
}

// ==========================================
// 5. MOSTRAR SERVIÇOS NA TELA
// ==========================================

function renderizarServicos() {
    lista.replaceChildren();

    let servicos;

    try {
        servicos = buscarServicos();
    } catch (erro) {
        console.error("Erro ao carregar serviços:", erro);

        const mensagem = document.createElement("p");
        mensagem.textContent =
            "Não foi possível carregar os serviços. Verifique o cadastro no painel.";

        lista.appendChild(mensagem);
        btnProximo.disabled = true;
        return;
    }

    if (servicos.length === 0) {
        const mensagem = document.createElement("p");
        mensagem.textContent =
            "Nenhum serviço disponível para agendamento.";

        lista.appendChild(mensagem);
        btnProximo.disabled = true;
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
}

// ==========================================
// 6. AVANÇAR PARA O CALENDÁRIO
// ==========================================

btnProximo.addEventListener("click", function() {
    if (!servicoSelecionado) {
        alert("Selecione um serviço primeiro!");
        return;
    }

    try {
        const servicosAtuais = buscarServicos();

        const registroAtual = servicosAtuais.find(function(item) {
            return String(item.id) === String(servicoSelecionado.id);
        });

        if (!registroAtual) {
            alert(
                "Este serviço não está mais disponível. " +
                "Selecione outro serviço."
            );

            servicoSelecionado = null;
            resumo.textContent = "Nenhum serviço selecionado";
            btnProximo.disabled = true;
            renderizarServicos();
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

        localStorage.setItem(
            CHAVE_SELECIONADO,
            JSON.stringify(servicoAtualizado)
        );

        window.location.href = "calendario.html";

    } catch (erro) {
        console.error(erro);
        alert("Não foi possível continuar. Tente novamente.");
    }
});

// ==========================================
// 7. INICIALIZAR
// ==========================================

btnProximo.disabled = true;
renderizarServicos();
