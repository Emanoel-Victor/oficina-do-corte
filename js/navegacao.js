
/* ==========================================
   OFICINA DO CORTE
   NAVEGAÇÃO DINÂMICA - PAINEL ADMINISTRATIVO

   FUNCIONALIDADES:
   - Suporte a módulos JavaScript
   - Navegação sem recarregamento
   - Preservação da página em caso de erro
   - Carregamento antecipado de CSS
   - Menu lateral padronizado
   - Compatibilidade com modais
   - Rodapé minimalista
   - Logout exclusivo em Configurações
========================================== */

(() => {
    "use strict";

    /* ======================================
       1. MÓDULOS DO PAINEL
    ====================================== */

    const MODULOS = {
        "dashboard.html": {
            titulo: "Dashboard",
            css: "../css/dashboard.css",
            script: "../js/dashboard.js",
            api: "OficinaDashboard"
        },

        "agendamentos.html": {
            titulo: "Agendamentos",
            css: "../css/agendamentos.css",
            script: "../js/agendamentos.js",
            api: "OficinaAgendamentos"
        },

        "clientes.html": {
            titulo: "Clientes",
            css: "../css/clientes.css",
            script: "../js/clientes.js",
            api: "OficinaClientes"
        },

        "fila.html": {
            titulo: "Fila de Espera",
            css: "../css/fila.css",
            script: "../js/fila.js",
            api: "OficinaFila"
        },

        "servicos.html": {
            titulo: "Serviços",
            css: "../css/servicos.css",
            script: "../js/servicos.js",
            api: "OficinaServicos"
        },

        "financeiro.html": {
            titulo: "Financeiro",
            css: "../css/financeiro.css",
            script: "../js/financeiro.js",
            api: "OficinaFinanceiro"
        },

        "relatorios.html": {
            titulo: "Relatórios",
            css: "../css/relatorios.css",
            script: "../js/relatorios.js",
            api: "OficinaRelatorios"
        },

        "configuracoes.html": {
            titulo: "Configurações",
            css: "../css/configuracoes.css",
            script: "../js/configuracoes.js",
            api: "OficinaConfiguracoes"
        }
    };

    /* ======================================
       2. MODAIS DOS MÓDULOS
    ====================================== */

    const IDS_MODAIS = [
        "modalHistorico",
        "modalAtendimento",
        "modalNovoAgendamento",
        "modalRemarcarAgendamento",
        "modalCliente",
        "modalPagamento",
        "modalRecebimento",
        "modalServico"
    ];

    const app = document.querySelector(".app");

    if (!app) {
        return;
    }

    /* ======================================
       3. MENU LATERAL MINIMALISTA
    ====================================== */

    function padronizarRodapeSidebar() {
        const sidebar = app.querySelector(
            ".sidebar"
        );

        if (!sidebar) {
            return;
        }

        const rodape = sidebar.querySelector(
            ".sidebar-footer"
        );

        if (!rodape) {
            return;
        }

        // Remove os botões e links antigos.
        rodape.replaceChildren();

        // Adiciona uma assinatura discreta.
        const assinatura =
            document.createElement("span");

        assinatura.className =
            "sidebar-rodape";

        assinatura.textContent =
            "Oficina do Corte";

        rodape.appendChild(assinatura);
    }

    /* ======================================
       4. ESTADO DA NAVEGAÇÃO
    ====================================== */

    const cache = new Map();

    const scriptsCarregados = new Map();

    let paginaAtual = obterPaginaAtual();

    let autorizado = false;

    let navegando = false;

    let proximaNavegacao = null;

    /* ======================================
       5. FUNÇÕES AUXILIARES
    ====================================== */

    function obterPaginaAtual() {
        return location.pathname
            .split("/")
            .pop();
    }

    function obterAPI(pagina) {
        const modulo = MODULOS[pagina];

        return modulo
            ? window[modulo.api]
            : null;
    }

    function destinoLink(link) {
        const href = link.getAttribute("href");

        if (!href || href === "#") {
            return null;
        }

        let url;

        try {
            url = new URL(
                href,
                location.href
            );
        } catch {
            return null;
        }

        if (url.origin !== location.origin) {
            return null;
        }

        return url.pathname
            .split("/")
            .pop();
    }

    /* ======================================
       6. ATUALIZAR MENU ATIVO
    ====================================== */

    function atualizarMenu(pagina) {
        document.querySelectorAll(
            ".sidebar nav a"
        ).forEach(link => {
            const estaAtivo =
                destinoLink(link) === pagina;

            link.classList.toggle(
                "ativo",
                estaAtivo
            );

            if (estaAtivo) {
                link.setAttribute(
                    "aria-current",
                    "page"
                );
            } else {
                link.removeAttribute(
                    "aria-current"
                );
            }
        });
    }

    /* ======================================
       7. CARREGAMENTO VISUAL
    ====================================== */

    function definirCarregamento(ativo) {
        const main = app.querySelector("main");

        if (main) {
            main.setAttribute(
                "aria-busy",
                String(ativo)
            );
        }

        app.classList.remove(
            "app-navegando"
        );
    }

    /* ======================================
       8. CARREGAR HTML DA PÁGINA
    ====================================== */

    async function carregarPagina(pagina) {
        if (cache.has(pagina)) {
            return cache.get(pagina);
        }

        const resposta = await fetch(pagina, {
            credentials: "same-origin",
            cache: "no-cache"
        });

        if (!resposta.ok) {
            throw new Error(
                "Erro ao carregar " +
                pagina +
                ": HTTP " +
                resposta.status
            );
        }

        const html = await resposta.text();

        const documento = new DOMParser()
            .parseFromString(
                html,
                "text/html"
            );

        const main = documento.querySelector(
            ".app main"
        );

        if (!main) {
            throw new Error(
                "Elemento main não encontrado em " +
                pagina
            );
        }

        const modais = [];

        for (const id of IDS_MODAIS) {
            const modal =
                documento.getElementById(id);

            if (
                modal &&
                !main.contains(modal)
            ) {
                modais.push(
                    modal.outerHTML
                );
            }
        }

        const dados = {
            main: main.outerHTML,
            modais
        };

        cache.set(pagina, dados);

        return dados;
    }

    /* ======================================
       9. CRIAR ELEMENTO HTML
    ====================================== */

    function criarElemento(html) {
        const template =
            document.createElement(
                "template"
            );

        template.innerHTML = html.trim();

        return template.content
            .firstElementChild;
    }

    /* ======================================
       10. IDENTIFICAR CSS DO MÓDULO
    ====================================== */

    function obterEstiloAtual() {
        const marcado =
            document.getElementById(
                "estiloModulo"
            );

        if (marcado) {
            return marcado;
        }

        const css =
            MODULOS[paginaAtual]?.css;

        if (!css) {
            return null;
        }

        const url = new URL(
            css,
            document.baseURI
        ).href;

        return Array.from(
            document.querySelectorAll(
                'link[rel="stylesheet"]'
            )
        ).find(link => {
            return link.href === url;
        }) || null;
    }

    /* ======================================
       11. PREPARAR CSS DA PRÓXIMA PÁGINA
    ====================================== */

    async function prepararEstilo(pagina) {
        const atual = obterEstiloAtual();

        const destino = new URL(
            MODULOS[pagina].css,
            document.baseURI
        ).href;

        if (atual?.href === destino) {
            return {
                confirmar() {},
                cancelar() {}
            };
        }

        const novo =
            document.createElement(
                "link"
            );

        novo.rel = "stylesheet";
        novo.href = destino;

        // Carrega o CSS antes da troca,
        // sem aplicá-lo antecipadamente.
        novo.media = "print";

        const carregamento = new Promise(
            (resolve, reject) => {
                novo.onload = resolve;

                novo.onerror = () => {
                    reject(
                        new Error(
                            "Erro ao carregar CSS: " +
                            destino
                        )
                    );
                };
            }
        );

        document.head.appendChild(novo);

        try {
            await carregamento;
        } catch (erro) {
            novo.remove();
            throw erro;
        }

        return {
            confirmar() {
                novo.id = "estiloModulo";
                novo.media = "all";

                if (
                    atual &&
                    atual !== novo
                ) {
                    atual.remove();
                }
            },

            cancelar() {
                novo.remove();
            }
        };
    }

    /* ======================================
       12. CARREGAR JAVASCRIPT DO MÓDULO
    ====================================== */

    async function carregarScript(pagina) {
        const modulo = MODULOS[pagina];

        if (!modulo) {
            throw new Error(
                "Módulo não encontrado: " +
                pagina
            );
        }

        const existente = obterAPI(pagina);

        if (
            existente &&
            typeof existente.iniciar === "function"
        ) {
            return;
        }

        if (!scriptsCarregados.has(pagina)) {
            const url = new URL(
                modulo.script,
                document.baseURI
            ).href;

            const promessa = import(url)
                .catch(erro => {
                    scriptsCarregados.delete(
                        pagina
                    );

                    throw erro;
                });

            scriptsCarregados.set(
                pagina,
                promessa
            );
        }

        await scriptsCarregados.get(
            pagina
        );

        const api = obterAPI(pagina);

        if (
            !api ||
            typeof api.iniciar !== "function"
        ) {
            throw new Error(
                "O módulo " +
                pagina +
                " não disponibilizou iniciar()."
            );
        }
    }

    /* ======================================
       13. REMOVER MODAIS ANTIGOS
    ====================================== */

    function removerModais() {
        for (const id of IDS_MODAIS) {
            const modal =
                document.getElementById(id);

            if (!modal) {
                continue;
            }

            if (
                typeof modal.close === "function" &&
                modal.open
            ) {
                modal.close();
            }

            modal.remove();
        }
    }

    /* ======================================
       14. NAVEGAÇÃO DINÂMICA
    ====================================== */

    async function navegar(
        pagina,
        adicionarHistorico = true
    ) {
        if (
            !autorizado ||
            !MODULOS[pagina]
        ) {
            return;
        }

        if (pagina === paginaAtual) {
            return;
        }

        if (navegando) {
            proximaNavegacao = {
                pagina,
                adicionarHistorico
            };

            return;
        }

        navegando = true;

        definirCarregamento(true);

        let estiloPreparado = null;

        let paginaAlterada = false;

        try {
            const [
                dados,
                estilo
            ] = await Promise.all([
                carregarPagina(pagina),
                prepararEstilo(pagina),
                carregarScript(pagina)
            ]);

            estiloPreparado = estilo;

            const novoMain =
                criarElemento(dados.main);

            if (!novoMain) {
                throw new Error(
                    "Conteúdo principal inválido."
                );
            }

            const novosModais =
                dados.modais
                    .map(criarElemento)
                    .filter(Boolean);

            const mainAtual =
                app.querySelector("main");

            if (!mainAtual) {
                throw new Error(
                    "Elemento main não encontrado."
                );
            }

            // Encerra o módulo anterior.
            const apiAnterior =
                obterAPI(paginaAtual);

            apiAnterior?.destruir?.();

            // Remove os modais anteriores.
            removerModais();

            // Insere o novo conteúdo.
            mainAtual.replaceWith(novoMain);

            // Insere os novos modais.
            for (const modal of novosModais) {
                document.body.appendChild(
                    modal
                );
            }

            // Ativa o CSS da página.
            estiloPreparado.confirmar();

            estiloPreparado = null;

            paginaAlterada = true;

            paginaAtual = pagina;

            atualizarMenu(pagina);

            document.title =
                MODULOS[pagina].titulo +
                " | Oficina do Corte";

            if (adicionarHistorico) {
                history.pushState(
                    { pagina },
                    "",
                    pagina
                );
            }

            // Inicializa o novo módulo.
            const apiNova = obterAPI(pagina);

            if (
                !apiNova ||
                typeof apiNova.iniciar !== "function"
            ) {
                throw new Error(
                    "Não foi possível iniciar " +
                    pagina
                );
            }

            await apiNova.iniciar();

            window.scrollTo(0, 0);

            console.log(
                "Navegação concluída:",
                pagina
            );

        } catch (erro) {
            console.error(
                "Erro na navegação:",
                erro
            );

            estiloPreparado?.cancelar();

            if (!paginaAlterada) {
                console.warn(
                    "Página anterior preservada."
                );
            } else {
                console.warn(
                    "A nova página foi inserida, " +
                    "mas houve falha na inicialização."
                );
            }

        } finally {
            navegando = false;

            definirCarregamento(false);

            if (proximaNavegacao) {
                const proxima =
                    proximaNavegacao;

                proximaNavegacao = null;

                if (
                    proxima.pagina !== paginaAtual
                ) {
                    void navegar(
                        proxima.pagina,
                        proxima.adicionarHistorico
                    );
                }
            }
        }
    }

    /* ======================================
       15. INTERCEPTAR LINKS DO MENU
    ====================================== */

    function interceptarMenu() {
        document.querySelectorAll(
            ".sidebar nav a"
        ).forEach(link => {
            link.addEventListener(
                "click",
                evento => {
                    if (
                        evento.defaultPrevented ||
                        evento.button !== 0 ||
                        evento.ctrlKey ||
                        evento.metaKey ||
                        evento.shiftKey ||
                        evento.altKey ||
                        link.target === "_blank"
                    ) {
                        return;
                    }

                    const pagina =
                        destinoLink(link);

                    if (!MODULOS[pagina]) {
                        return;
                    }

                    evento.preventDefault();

                    if (autorizado) {
                        void navegar(pagina);
                    }
                }
            );
        });
    }

    /* ======================================
       16. AUTORIZAÇÃO ADMINISTRATIVA
    ====================================== */

    function observarAutorizacao() {
        const html =
            document.documentElement;

        const observador =
            new MutationObserver(
                verificar
            );

        function verificar() {
            if (
                !html.classList.contains(
                    "verificando-acesso"
                )
            ) {
                autorizado = true;

                observador.disconnect();
            }
        }

        observador.observe(html, {
            attributes: true,
            attributeFilter: ["class"]
        });

        verificar();
    }

    /* ======================================
       17. HISTÓRICO DO NAVEGADOR
    ====================================== */

    function configurarHistorico() {
        window.addEventListener(
            "popstate",
            () => {
                const pagina =
                    obterPaginaAtual();

                if (MODULOS[pagina]) {
                    void navegar(
                        pagina,
                        false
                    );
                } else {
                    location.reload();
                }
            }
        );
    }

    /* ======================================
       18. PRÉ-CARREGAMENTO DE HTML
    ====================================== */

    function preCarregarPaginas() {
        for (
            const pagina of
            Object.keys(MODULOS)
        ) {
            if (pagina === paginaAtual) {
                continue;
            }

            carregarPagina(pagina)
                .catch(erro => {
                    console.warn(
                        "Falha no pré-carregamento:",
                        pagina,
                        erro
                    );
                });
        }
    }

    /* ======================================
       19. INICIALIZAÇÃO
    ====================================== */

    function iniciar() {
        if (!MODULOS[paginaAtual]) {
            return;
        }

        // Remove os botões antigos
        // do rodapé da sidebar.
        padronizarRodapeSidebar();

        // Ativa a navegação dinâmica.
        interceptarMenu();

        // Aguarda autorização administrativa.
        observarAutorizacao();

        // Configura voltar e avançar.
        configurarHistorico();

        // Destaca a aba atual.
        atualizarMenu(paginaAtual);

        const html =
            document.documentElement;

        const observador =
            new MutationObserver(() => {
                if (
                    html.classList.contains(
                        "verificando-acesso"
                    )
                ) {
                    return;
                }

                observador.disconnect();

                preCarregarPaginas();
            });

        observador.observe(html, {
            attributes: true,
            attributeFilter: ["class"]
        });

        if (
            !html.classList.contains(
                "verificando-acesso"
            )
        ) {
            observador.disconnect();

            preCarregarPaginas();
        }

        console.log(
            "Oficina do Corte: " +
            Object.keys(MODULOS).length +
            " módulos preparados."
        );
    }

    iniciar();

})();
