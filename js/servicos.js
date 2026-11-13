
/* ==========================================
   OFICINA DO CORTE
   GERENCIAMENTO DE SERVIÇOS
   SUPABASE + NAVEGAÇÃO DINÂMICA
========================================== */

import { supabase } from "./supabase-config.js";

const CHAVE_SERVICOS = "servicosOficinaDoCorte";

let listaServicos = [];
let processando = false;
let carregando = false;
let servicoEmEdicao = null;
let controlador = null;
let versao = 0;
let elementos = {};

const IDS = [
    "tabelaServicos",
    "totalServicos",
    "servicosAtivos",
    "servicosInativos",
    "pesquisaServicos",
    "filtroSituacao",
    "btnNovoServico",
    "mensagemVazia",
    "modalServico",
    "formServico",
    "tituloModal",
    "nomeServico",
    "precoServico",
    "duracaoServico",
    "servicoAtivo",
    "fecharModal"
];

const $ = id => document.getElementById(id);

function el(id) {
    return elementos[id] || $(id);
}

function formatarMoeda(valor) {
    const numero = Number(valor);

    return (
        Number.isFinite(numero) ? numero : 0
    ).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });
}

function normalizar(texto) {
    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function criarCelula(linha, texto) {
    const td = document.createElement("td");
    td.textContent = String(texto ?? "—");
    linha.appendChild(td);
    return td;
}

function criarBotao(texto, acao) {
    const botao = document.createElement("button");

    botao.type = "button";
    botao.className = "acao";
    botao.textContent = texto;
    botao.disabled = processando;

    botao.addEventListener("click", acao);

    return botao;
}

function mostrarErro(erro, mensagem) {
    console.error(mensagem, erro);

    alert(
        mensagem +
        (erro?.message ? "\n" + erro.message : "")
    );
}

function validarServico(nome, preco, duracao) {
    if (
        typeof nome !== "string" ||
        nome.trim().length < 3 ||
        nome.trim().length > 80
    ) {
        alert(
            "O nome deve ter entre 3 e 80 caracteres."
        );
        return false;
    }

    if (
        !Number.isFinite(preco) ||
        preco < 0
    ) {
        alert("Informe um preço válido.");
        return false;
    }

    if (
        !Number.isInteger(duracao) ||
        duracao < 1 ||
        duracao > 480
    ) {
        alert(
            "Informe uma duração entre 1 e 480 minutos."
        );
        return false;
    }

    return true;
}

// ==========================================
// CÓPIA LOCAL PARA COMPATIBILIDADE
// ==========================================

function sincronizarCopiaLocal(servicos) {
    try {
        const texto = localStorage.getItem(
            CHAVE_SERVICOS
        );

        const existentes = texto
            ? JSON.parse(texto)
            : [];

        if (!Array.isArray(existentes)) {
            throw new Error(
                "Cadastro local de serviços inválido."
            );
        }

        const mapa = new Map();

        // Preserva registros locais adicionais.
        for (const servico of existentes) {
            if (
                servico &&
                servico.id !== undefined &&
                servico.id !== null
            ) {
                mapa.set(
                    String(servico.id),
                    servico
                );
            }
        }

        // O Supabase prevalece para IDs iguais.
        for (const servico of servicos) {
            mapa.set(
                String(servico.id),
                {
                    ...mapa.get(String(servico.id)),
                    ...servico
                }
            );
        }

        localStorage.setItem(
            CHAVE_SERVICOS,
            JSON.stringify(
                Array.from(mapa.values())
            )
        );
    } catch (erro) {
        console.warn(
            "Não foi possível atualizar a cópia local:",
            erro
        );
    }
}

// ==========================================
// CONSULTAR SUPABASE
// ==========================================

async function consultarServicos() {
    const todos = [];
    const tamanhoPagina = 500;
    let inicio = 0;

    while (true) {
        const { data, error } = await supabase
            .from("servicos")
            .select("id,nome,preco,duracao,ativo")
            .order("id", { ascending: true })
            .range(
                inicio,
                inicio + tamanhoPagina - 1
            );

        if (error) throw error;

        const pagina = data || [];
        todos.push(...pagina);

        if (pagina.length < tamanhoPagina) {
            break;
        }

        inicio += tamanhoPagina;
    }

    return todos;
}

// ==========================================
// INDICADORES
// ==========================================

function atualizarIndicadores() {
    const ativos = listaServicos.filter(
        item => item.ativo === true
    ).length;

    el("totalServicos").textContent =
        listaServicos.length;

    el("servicosAtivos").textContent =
        ativos;

    el("servicosInativos").textContent =
        listaServicos.length - ativos;
}

// ==========================================
// RENDERIZAR
// ==========================================

function renderizarServicos() {
    const tabela = el("tabelaServicos");

    if (!tabela) return;

    atualizarIndicadores();

    const pesquisa = normalizar(
        el("pesquisaServicos").value
    );

    const filtro = el("filtroSituacao").value;

    const filtrados = listaServicos.filter(
        servico => {
            const correspondePesquisa =
                normalizar(servico.nome)
                    .includes(pesquisa);

            const correspondeFiltro =
                filtro === "Todos" ||
                (filtro === "Ativo" &&
                    servico.ativo === true) ||
                (filtro === "Inativo" &&
                    servico.ativo !== true);

            return correspondePesquisa &&
                correspondeFiltro;
        }
    );

    tabela.replaceChildren();

    el("mensagemVazia").hidden =
        filtrados.length > 0;

    if (!filtrados.length) {
        const linha = document.createElement("tr");

        const celula = criarCelula(
            linha,
            "Nenhum serviço encontrado."
        );

        celula.colSpan = 5;
        tabela.appendChild(linha);
        return;
    }

    filtrados.forEach(servico => {
        const linha = document.createElement("tr");

        criarCelula(linha, servico.nome);

        criarCelula(
            linha,
            formatarMoeda(servico.preco)
        );

        criarCelula(
            linha,
            servico.duracao + " minutos"
        );

        const situacao = document.createElement("td");
        const etiqueta = document.createElement("span");

        etiqueta.className = servico.ativo
            ? "status status-ativo"
            : "status status-inativo";

        etiqueta.textContent = servico.ativo
            ? "Ativo"
            : "Inativo";

        situacao.appendChild(etiqueta);
        linha.appendChild(situacao);

        const acoes = document.createElement("td");
        const grupo = document.createElement("div");

        grupo.className = "acoes";

        grupo.appendChild(
            criarBotao(
                "Editar",
                () => abrirEdicao(servico.id)
            )
        );

        grupo.appendChild(
            criarBotao(
                servico.ativo
                    ? "Desativar"
                    : "Ativar",
                () => alternarSituacao(servico.id)
            )
        );

        acoes.appendChild(grupo);
        linha.appendChild(acoes);

        tabela.appendChild(linha);
    });
}

// ==========================================
// ATUALIZAÇÃO
// ==========================================

async function atualizar() {
    if (
        !el("tabelaServicos") ||
        carregando ||
        processando
    ) {
        return;
    }

    carregando = true;
    const minhaVersao = versao;

    try {
        const servicos = await consultarServicos();

        if (
            minhaVersao !== versao ||
            !el("tabelaServicos")
        ) {
            return;
        }

        listaServicos = servicos;

        sincronizarCopiaLocal(servicos);
        renderizarServicos();
    } catch (erro) {
        if (minhaVersao === versao) {
            mostrarErro(
                erro,
                "Não foi possível carregar os serviços."
            );
        }
    } finally {
        if (minhaVersao === versao) {
            carregando = false;
        }
    }
}

// ==========================================
// MODAL
// ==========================================

function abrirNovoServico() {
    if (processando) return;

    servicoEmEdicao = null;

    el("formServico").reset();

    el("tituloModal").textContent =
        "Cadastrar serviço";

    el("servicoAtivo").checked = true;

    el("modalServico").showModal();
    el("nomeServico").focus();
}

function abrirEdicao(id) {
    if (processando) return;

    const servico = listaServicos.find(
        item => String(item.id) === String(id)
    );

    if (!servico) {
        alert("Serviço não encontrado.");
        return;
    }

    servicoEmEdicao = servico.id;

    el("formServico").reset();

    el("tituloModal").textContent =
        "Editar serviço";

    el("nomeServico").value =
        servico.nome;

    el("precoServico").value =
        servico.preco;

    el("duracaoServico").value =
        servico.duracao;

    el("servicoAtivo").checked =
        servico.ativo === true;

    el("modalServico").showModal();
}

function fecharModal() {
    if (processando) return;

    const modal = el("modalServico");

    if (modal?.open) {
        modal.close();
    }

    servicoEmEdicao = null;
}

// ==========================================
// SALVAR CADASTRO OU EDIÇÃO
// ==========================================

async function salvarServico(evento) {
    evento.preventDefault();

    if (processando) return;

    const nome = el("nomeServico").value.trim();

    const precoTexto =
        el("precoServico").value.trim();

    const duracaoTexto =
        el("duracaoServico").value.trim();

    const preco = precoTexto === ""
        ? NaN
        : Number(precoTexto);

    const duracao = duracaoTexto === ""
        ? NaN
        : Number(duracaoTexto);

    const ativo = el("servicoAtivo").checked;

    if (!validarServico(nome, preco, duracao)) {
        return;
    }

    const idEdicao = servicoEmEdicao;

    const duplicado = listaServicos.some(
        item =>
            String(item.id) !== String(idEdicao) &&
            normalizar(item.nome) === normalizar(nome)
    );

    if (duplicado) {
        alert(
            "Já existe outro serviço com esse nome."
        );
        return;
    }

    processando = true;

    const dados = {
        nome,
        preco,
        duracao,
        ativo
    };

    const minhaVersao = versao;

    try {
        let resultado;

        if (idEdicao === null) {
            resultado = await supabase
                .from("servicos")
                .insert(dados)
                .select("id");
        } else {
            resultado = await supabase
                .from("servicos")
                .update(dados)
                .eq("id", idEdicao)
                .select("id");
        }

        if (resultado.error) {
            throw resultado.error;
        }

        if (!resultado.data?.length) {
            throw new Error(
                "Nenhuma alteração foi confirmada pelo banco."
            );
        }

        if (minhaVersao !== versao) return;

        el("modalServico").close();
        servicoEmEdicao = null;

        const atualizados = await consultarServicos();

        if (minhaVersao !== versao) return;

        listaServicos = atualizados;
        sincronizarCopiaLocal(atualizados);
        renderizarServicos();

        alert(
            idEdicao === null
                ? "Serviço cadastrado com sucesso!"
                : "Serviço atualizado com sucesso!"
        );
    } catch (erro) {
        if (minhaVersao === versao) {
            mostrarErro(
                erro,
                "Não foi possível salvar o serviço."
            );
        }
    } finally {
        if (minhaVersao === versao) {
            processando = false;
        }
    }
}

// ==========================================
// ATIVAR / DESATIVAR
// ==========================================

async function alternarSituacao(id) {
    if (processando) return;

    const servico = listaServicos.find(
        item => String(item.id) === String(id)
    );

    if (!servico) {
        alert("Serviço não encontrado.");
        return;
    }

    const acao = servico.ativo
        ? "desativar"
        : "ativar";

    if (!confirm(
        `Deseja ${acao} "${servico.nome}"?`
    )) {
        return;
    }

    processando = true;
    const minhaVersao = versao;

    try {
        const { data, error } = await supabase
            .from("servicos")
            .update({
                ativo: !servico.ativo
            })
            .eq("id", id)
            .eq("ativo", servico.ativo)
            .select("id");

        if (error) throw error;

        if (!data?.length) {
            throw new Error(
                "O serviço foi alterado por outro processo " +
                "ou a atualização não foi permitida."
            );
        }

        if (minhaVersao !== versao) return;

        const atualizados = await consultarServicos();

        if (minhaVersao !== versao) return;

        listaServicos = atualizados;
        sincronizarCopiaLocal(atualizados);
        renderizarServicos();

        alert("Situação atualizada com sucesso!");
    } catch (erro) {
        if (minhaVersao === versao) {
            mostrarErro(
                erro,
                "Erro ao alterar a situação do serviço."
            );
        }
    } finally {
        if (minhaVersao === versao) {
            processando = false;
        }
    }
}

// ==========================================
// CICLO DE VIDA
// ==========================================

function iniciar() {
    destruir();

    const ausentes = IDS.filter(id => !$(id));

    if (ausentes.length) {
        console.warn(
            "Elementos ausentes em Serviços:",
            ausentes
        );
        return;
    }

    elementos = Object.fromEntries(
        IDS.map(id => [id, $(id)])
    );

    controlador = new AbortController();
    const signal = controlador.signal;

    el("btnNovoServico").addEventListener(
        "click",
        abrirNovoServico,
        { signal }
    );

    el("formServico").addEventListener(
        "submit",
        salvarServico,
        { signal }
    );

    el("fecharModal").addEventListener(
        "click",
        fecharModal,
        { signal }
    );

    el("pesquisaServicos").addEventListener(
        "input",
        renderizarServicos,
        { signal }
    );

    el("filtroSituacao").addEventListener(
        "change",
        renderizarServicos,
        { signal }
    );

    el("modalServico").addEventListener(
        "close",
        () => {
            if (!processando) {
                servicoEmEdicao = null;
            }
        },
        { signal }
    );

    window.addEventListener(
        "focus",
        atualizar,
        { signal }
    );

    el("tabelaServicos").innerHTML =
        '<tr><td colspan="5">' +
        'Carregando serviços...</td></tr>';

    atualizar();

    console.log("Módulo Serviços iniciado.");
}

function destruir() {
    versao++;

    controlador?.abort();
    controlador = null;

    const modal = el("modalServico");

    if (modal?.open) {
        modal.close();
    }

    elementos = {};
    listaServicos = [];
    servicoEmEdicao = null;
    carregando = false;
    processando = false;
}

window.OficinaServicos = {
    iniciar,
    atualizar,
    destruir
};

if ($("tabelaServicos")) {
    iniciar();
}
