
/* ==========================================
   OFICINA DO CORTE
   ETAPA 2 - CALENDÁRIO ONLINE
   SUPABASE + CONFIGURAÇÕES COMPARTILHADAS
========================================== */

import { supabase } from "./supabase-config.js";

(() => {
    "use strict";

    console.log("CALENDÁRIO SUPABASE CARREGADO!");

    // ======================================
    // 1. CONSTANTES E ESTADO
    // ======================================

    const CHAVE_SERVICO = "servicoSelecionado";
    const CHAVE_TEMPORARIA = "agendamentoTemporario";

    const ID_CONFIGURACOES = 1;
    const LIMITE_DIAS = 90;

    const elementos = {
        nomeServico: document.getElementById(
            "nomeServico"
        ),
        precoServico: document.getElementById(
            "precoServico"
        ),
        data: document.getElementById(
            "dataAgendamento"
        ),
        mensagemData: document.getElementById(
            "mensagemData"
        ),
        funcionamento: document.getElementById(
            "horarioFuncionamento"
        ),
        lista: document.getElementById(
            "listaHorarios"
        ),
        mensagemHorario: document.getElementById(
            "mensagemHorario"
        ),
        resumoData: document.getElementById(
            "resumoData"
        ),
        resumoHorario: document.getElementById(
            "resumoHorario"
        ),
        continuar: document.getElementById(
            "btnContinuar"
        )
    };

    let servicoSelecionado = null;
    let configuracoes = null;

    let dataSelecionada = "";
    let horarioSelecionado = "";

    let carregando = false;
    let consultaAtual = 0;
    let disponibilidadeValidada = false;

    // ======================================
    // 2. FUNÇÕES AUXILIARES
    // ======================================

    function formatarMoeda(valor) {
        return Number(valor).toLocaleString(
            "pt-BR",
            {
                style: "currency",
                currency: "BRL"
            }
        );
    }

    function dataLocal(data) {
        const ano = data.getFullYear();

        const mes = String(
            data.getMonth() + 1
        ).padStart(2, "0");

        const dia = String(
            data.getDate()
        ).padStart(2, "0");

        return `${ano}-${mes}-${dia}`;
    }

    function adicionarDias(data, dias) {
        return new Date(
            data.getFullYear(),
            data.getMonth(),
            data.getDate() + dias
        );
    }

    function interpretarData(valor) {
        if (
            typeof valor !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(valor)
        ) {
            return null;
        }

        const [ano, mes, dia] = valor
            .split("-")
            .map(Number);

        const resultado = new Date(
            ano,
            mes - 1,
            dia
        );

        if (
            resultado.getFullYear() !== ano ||
            resultado.getMonth() !== mes - 1 ||
            resultado.getDate() !== dia
        ) {
            return null;
        }

        return resultado;
    }

    function formatarDataBR(valor) {
        const data = interpretarData(valor);

        return data
            ? data.toLocaleDateString("pt-BR")
            : "Data inválida";
    }

    function horarioParaMinutos(horario) {
        if (typeof horario !== "string") {
            return NaN;
        }

        const partes = horario.match(
            /^(\d{2}):(\d{2})(?::\d{2})?$/
        );

        if (!partes) return NaN;

        const horas = Number(partes[1]);
        const minutos = Number(partes[2]);

        if (
            horas > 23 ||
            minutos > 59
        ) {
            return NaN;
        }

        return horas * 60 + minutos;
    }

    function formatarHorario(minutos) {
        const horas = Math.floor(
            minutos / 60
        );

        const resto = minutos % 60;

        return (
            String(horas).padStart(2, "0") +
            ":" +
            String(resto).padStart(2, "0")
        );
    }

    function exibirMensagem(elemento, texto) {
        if (elemento) {
            elemento.textContent = texto;
        }
    }

    function atualizarBotao() {
        if (!elementos.continuar) return;

        elementos.continuar.disabled = !(
            servicoSelecionado &&
            configuracoes &&
            dataSelecionada &&
            horarioSelecionado &&
            disponibilidadeValidada &&
            !carregando
        );
    }

    function limparSelecao() {
        horarioSelecionado = "";
        disponibilidadeValidada = false;

        elementos.resumoHorario.textContent =
            "Nenhum horário selecionado";

        localStorage.removeItem(
            CHAVE_TEMPORARIA
        );

        atualizarBotao();
    }

    function iniciarCarregamento() {
        carregando = true;

        limparSelecao();
        elementos.lista.replaceChildren();

        exibirMensagem(
            elementos.mensagemHorario,
            "Consultando horários disponíveis..."
        );

        atualizarBotao();
    }

    function finalizarCarregamento() {
        carregando = false;
        atualizarBotao();
    }

    // ======================================
    // 3. CONFIGURAÇÕES DO SUPABASE
    // ======================================

    function validarConfiguracoes(dados) {
        if (!dados) {
            throw new Error(
                "Configurações não encontradas."
            );
        }

        const intervalo = Number(
            dados.intervalo_agendamento
        );

        const duracao = Number(
            dados.duracao_padrao
        );

        const antecedencia = Number(
            dados.antecedencia_minima
        );

        if (![15, 30, 60].includes(intervalo)) {
            throw new Error(
                "Intervalo de agendamento inválido."
            );
        }

        if (
            !Number.isInteger(duracao) ||
            duracao < 15 ||
            duracao > 240
        ) {
            throw new Error(
                "Duração padrão inválida."
            );
        }

        if (
            !Number.isInteger(antecedencia) ||
            antecedencia < 0 ||
            antecedencia > 1440
        ) {
            throw new Error(
                "Antecedência mínima inválida."
            );
        }

        if (
            !Array.isArray(dados.horarios) ||
            dados.horarios.length !== 7
        ) {
            throw new Error(
                "Horários de funcionamento inválidos."
            );
        }

        const horarios = dados.horarios.map(
            (dia, indice) => {
                if (
                    !dia ||
                    typeof dia.ativo !== "boolean" ||
                    !Array.isArray(dia.periodos)
                ) {
                    throw new Error(
                        `Configuração inválida no dia ${indice}.`
                    );
                }

                if (!dia.ativo) {
                    return {
                        ativo: false,
                        periodos: []
                    };
                }

                if (
                    dia.periodos.length === 0 ||
                    dia.periodos.length > 2
                ) {
                    throw new Error(
                        `Períodos inválidos no dia ${indice}.`
                    );
                }

                const periodos = dia.periodos.map(
                    periodo => {
                        const inicio =
                            horarioParaMinutos(
                                periodo.inicio
                            );

                        const fim =
                            horarioParaMinutos(
                                periodo.fim
                            );

                        if (
                            !Number.isFinite(inicio) ||
                            !Number.isFinite(fim) ||
                            inicio >= fim
                        ) {
                            throw new Error(
                                `Horário inválido no dia ${indice}.`
                            );
                        }

                        return { inicio, fim };
                    }
                );

                periodos.sort(
                    (a, b) => a.inicio - b.inicio
                );

                for (
                    let i = 1;
                    i < periodos.length;
                    i++
                ) {
                    if (
                        periodos[i].inicio <
                        periodos[i - 1].fim
                    ) {
                        throw new Error(
                            `Períodos sobrepostos no dia ${indice}.`
                        );
                    }
                }

                return {
                    ativo: true,
                    periodos
                };
            }
        );

        return {
            intervaloAgendamento: intervalo,
            duracaoPadrao: duracao,
            antecedenciaMinima: antecedencia,
            horarios
        };
    }


    async function carregarConfiguracoes() {
        const { data, error } = await supabase
            .rpc("consultar_configuracoes_publicas");

        if (error) {
            throw error;
        }

        if (!Array.isArray(data) || data.length === 0) {
            throw new Error(
                "Configurações públicas não encontradas."
            );
        }

        return validarConfiguracoes(data[0]);
    }


    // ======================================
    // 4. SERVIÇO SELECIONADO
    // ======================================

    async function carregarServico() {
        const salvo = localStorage.getItem(
            CHAVE_SERVICO
        );

        if (!salvo) {
            throw new Error(
                "Nenhum serviço foi selecionado."
            );
        }

        let servicoLocal;

        try {
            servicoLocal = JSON.parse(salvo);
        } catch {
            throw new Error(
                "Os dados do serviço são inválidos."
            );
        }

        const id = Number(servicoLocal?.id);

        if (
            !Number.isSafeInteger(id) ||
            id <= 0
        ) {
            throw new Error(
                "Selecione um serviço novamente."
            );
        }

        const { data, error } = await supabase
            .from("servicos")
            .select(
                "id, nome, preco, duracao, ativo"
            )
            .eq("id", id)
            .eq("ativo", true)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error(
                "Serviço indisponível. Selecione outro."
            );
        }

        const preco = Number(data.preco);

        // Duração nula usa o padrão.
        // Duração inválida não é aceita.
        const semDuracao =
            data.duracao === null ||
            data.duracao === undefined ||
            data.duracao === "";

        const duracao = semDuracao
            ? configuracoes.duracaoPadrao
            : Number(data.duracao);

        if (
            !Number.isFinite(preco) ||
            preco < 0 ||
            !Number.isInteger(duracao) ||
            duracao <= 0
        ) {
            throw new Error(
                "O cadastro do serviço precisa ser corrigido."
            );
        }

        servicoSelecionado = {
            id: data.id,
            nome: data.nome,
            preco,
            duracao,
            ativo: true
        };

        elementos.nomeServico.textContent =
            servicoSelecionado.nome;

        elementos.precoServico.textContent =
            formatarMoeda(preco);

        localStorage.setItem(
            CHAVE_SERVICO,
            JSON.stringify(servicoSelecionado)
        );
    }

    function obterDuracaoServico() {
        return servicoSelecionado?.duracao ??
            configuracoes.duracaoPadrao;
    }

    // ======================================
    // 5. EXPEDIENTE
    // ======================================

    function obterPeriodos(data) {
        if (!configuracoes) return [];

        const dia = configuracoes.horarios[
            data.getDay()
        ];

        if (!dia?.ativo) return [];

        return dia.periodos;
    }

    function horarioCabeNoExpediente(
        data,
        horario,
        duracao
    ) {
        const dia = interpretarData(data);

        if (!dia) return false;

        const inicio = horarioParaMinutos(
            horario
        );

        if (!Number.isFinite(inicio)) {
            return false;
        }

        return obterPeriodos(dia).some(
            periodo =>
                inicio >= periodo.inicio &&
                inicio + duracao <= periodo.fim
        );
    }

    function horarioSegueIntervalo(
        data,
        horario
    ) {
        const dia = interpretarData(data);

        if (!dia) return false;

        const inicio = horarioParaMinutos(
            horario
        );

        if (!Number.isFinite(inicio)) {
            return false;
        }

        const intervalo =
            configuracoes.intervaloAgendamento;

        return obterPeriodos(dia).some(
            periodo =>
                inicio >= periodo.inicio &&
                (inicio - periodo.inicio) %
                    intervalo === 0
        );
    }

    // ======================================
    // 6. DISPONIBILIDADE NO SUPABASE
    // ======================================

    async function consultarOcupados(data) {
        const { data: reservas, error } =
            await supabase.rpc(
                "consultar_disponibilidade",
                {
                    p_data: data
                }
            );

        if (error) throw error;

        if (!Array.isArray(reservas)) {
            throw new Error(
                "Resposta de disponibilidade inválida."
            );
        }

        const ocupados = reservas.map(
            item => ({
                inicio: horarioParaMinutos(
                    item.horario
                ),
                duracao: Number(item.duracao)
            })
        );

        if (
            ocupados.some(item =>
                !Number.isFinite(item.inicio) ||
                !Number.isInteger(item.duracao) ||
                item.duracao <= 0
            )
        ) {
            throw new Error(
                "Dados de disponibilidade inválidos."
            );
        }

        return ocupados;
    }

    function horarioOcupado(
        inicio,
        duracao,
        ocupados
    ) {
        const fim = inicio + duracao;

        return ocupados.some(reserva => {
            const fimExistente =
                reserva.inicio + reserva.duracao;

            return (
                inicio < fimExistente &&
                fim > reserva.inicio
            );
        });
    }

    // ======================================
    // 7. DATA E ANTECEDÊNCIA
    // ======================================

    function dataDentroDoLimite(valor) {
        const data = interpretarData(valor);

        if (!data) return false;

        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);

        const limite = adicionarDias(
            hoje,
            LIMITE_DIAS
        );

        return (
            data >= hoje &&
            data <= limite
        );
    }

    function horarioJaPassou(data, horario) {
        const dia = interpretarData(data);

        if (!dia || !configuracoes) {
            return true;
        }

        const minutos = horarioParaMinutos(
            horario
        );

        if (!Number.isFinite(minutos)) {
            return true;
        }

        dia.setHours(
            Math.floor(minutos / 60),
            minutos % 60,
            0,
            0
        );

        const limite = new Date(
            Date.now() +
            configuracoes.antecedenciaMinima *
                60000
        );

        return dia <= limite;
    }

    // ======================================
    // 8. GERAR HORÁRIOS
    // ======================================

    function gerarHorarios(
        periodos,
        ocupados,
        data
    ) {
        const disponiveis = [];

        const intervalo =
            configuracoes.intervaloAgendamento;

        const duracao = obterDuracaoServico();

        for (const periodo of periodos) {
            for (
                let inicio = periodo.inicio;
                inicio + duracao <= periodo.fim;
                inicio += intervalo
            ) {
                const horario =
                    formatarHorario(inicio);

                if (
                    horarioJaPassou(
                        data,
                        horario
                    )
                ) {
                    continue;
                }

                if (
                    horarioOcupado(
                        inicio,
                        duracao,
                        ocupados
                    )
                ) {
                    continue;
                }

                disponiveis.push(horario);
            }
        }

        return [...new Set(disponiveis)];
    }

    // ======================================
    // 9. SELECIONAR HORÁRIO
    // ======================================

    function selecionarHorario(
        horario,
        botao
    ) {
        if (
            carregando ||
            !configuracoes ||
            !disponibilidadeValidada
        ) {
            return;
        }

        if (
            !horarioCabeNoExpediente(
                dataSelecionada,
                horario,
                obterDuracaoServico()
            ) ||
            !horarioSegueIntervalo(
                dataSelecionada,
                horario
            ) ||
            horarioJaPassou(
                dataSelecionada,
                horario
            )
        ) {
            limparSelecao();

            exibirMensagem(
                elementos.mensagemHorario,
                "Este horário não está mais disponível."
            );

            return;
        }

        horarioSelecionado = horario;

        const botoes = elementos.lista
            .querySelectorAll("button");

        botoes.forEach(item => {
            item.classList.remove(
                "selecionado",
                "ativo"
            );

            item.setAttribute(
                "aria-pressed",
                "false"
            );
        });

        botao.classList.add(
            "selecionado",
            "ativo"
        );

        botao.setAttribute(
            "aria-pressed",
            "true"
        );

        elementos.resumoHorario.textContent =
            horario;

        exibirMensagem(
            elementos.mensagemHorario,
            `Horário selecionado: ${horario}`
        );

        atualizarBotao();
    }

    // ======================================
    // 10. RENDERIZAR HORÁRIOS
    // ======================================

    function renderizarHorarios(horarios) {
        elementos.lista.replaceChildren();

        if (horarios.length === 0) {
            exibirMensagem(
                elementos.mensagemHorario,
                "Não há horários disponíveis para esta data."
            );

            return;
        }

        const fragmento =
            document.createDocumentFragment();

        horarios.forEach(horario => {
            const botao =
                document.createElement("button");

            botao.type = "button";
            botao.className = "horario";
            botao.textContent = horario;

            botao.setAttribute(
                "aria-pressed",
                "false"
            );

            botao.addEventListener(
                "click",
                () => selecionarHorario(
                    horario,
                    botao
                )
            );

            fragmento.appendChild(botao);
        });

        elementos.lista.appendChild(
            fragmento
        );

        exibirMensagem(
            elementos.mensagemHorario,
            `${horarios.length} horário(s) disponível(is).`
        );
    }

    // ======================================
    // 11. CONSULTAR DATA
    // ======================================

    async function atualizarData() {
        const numeroConsulta = ++consultaAtual;

        dataSelecionada =
            elementos.data.value;

        elementos.resumoData.textContent =
            dataSelecionada
                ? formatarDataBR(dataSelecionada)
                : "Nenhuma data selecionada";

        iniciarCarregamento();

        if (!dataSelecionada) {
            elementos.funcionamento.textContent =
                "";

            exibirMensagem(
                elementos.mensagemData,
                "Escolha uma data."
            );

            exibirMensagem(
                elementos.mensagemHorario,
                ""
            );

            finalizarCarregamento();
            return;
        }

        if (!dataDentroDoLimite(
            dataSelecionada
        )) {
            elementos.funcionamento.textContent =
                "";

            exibirMensagem(
                elementos.mensagemData,
                "Escolha uma data válida dentro dos próximos 90 dias."
            );

            exibirMensagem(
                elementos.mensagemHorario,
                ""
            );

            finalizarCarregamento();
            return;
        }

        const dataConsulta = dataSelecionada;

        try {
            // Busca as configurações compartilhadas
            // diretamente no Supabase.
            const novasConfiguracoes =
                await carregarConfiguracoes();

            if (
                numeroConsulta !== consultaAtual
            ) {
                return;
            }

            configuracoes = novasConfiguracoes;

            const dia = interpretarData(
                dataConsulta
            );

            const periodos = obterPeriodos(dia);

            if (periodos.length === 0) {
                elementos.funcionamento.textContent =
                    "Barbearia fechada nesta data.";

                exibirMensagem(
                    elementos.mensagemData,
                    "Não há atendimento neste dia."
                );

                exibirMensagem(
                    elementos.mensagemHorario,
                    ""
                );

                return;
            }

            elementos.funcionamento.textContent =
                "Funcionamento: " +
                periodos.map(periodo =>
                    `${formatarHorario(periodo.inicio)} às ` +
                    `${formatarHorario(periodo.fim)}`
                ).join(" | ");

            exibirMensagem(
                elementos.mensagemData,
                "Data selecionada: " +
                formatarDataBR(dataConsulta)
            );

            const ocupados =
                await consultarOcupados(
                    dataConsulta
                );

            if (
                numeroConsulta !== consultaAtual
            ) {
                return;
            }

            const horarios = gerarHorarios(
                periodos,
                ocupados,
                dataConsulta
            );

            renderizarHorarios(horarios);

            // A lista foi validada com dados
            // recebidos do Supabase.
            disponibilidadeValidada = true;

        } catch (erro) {
            if (
                numeroConsulta !== consultaAtual
            ) {
                return;
            }

            console.error(
                "Erro ao consultar calendário:",
                erro
            );

            configuracoes = null;

            elementos.lista.replaceChildren();

            elementos.funcionamento.textContent =
                "Funcionamento indisponível.";

            exibirMensagem(
                elementos.mensagemHorario,
                "Não foi possível consultar os horários. Tente novamente."
            );

            limparSelecao();

        } finally {
            if (
                numeroConsulta === consultaAtual
            ) {
                finalizarCarregamento();
            }
        }
    }

    // ======================================
    // 12. CONTINUAR PARA CONFIRMAÇÃO
    // ======================================

    async function continuar() {
        if (
            carregando ||
            !disponibilidadeValidada ||
            !dataSelecionada ||
            !horarioSelecionado ||
            !servicoSelecionado ||
            !configuracoes
        ) {
            return;
        }

        const data = dataSelecionada;
        const horario = horarioSelecionado;

        carregando = true;
        atualizarBotao();

        elementos.continuar.textContent =
            "Verificando horário...";

        let atualizarLista = false;

        try {
            // Reconsulta as configurações
            // compartilhadas antes de avançar.
            configuracoes =
                await carregarConfiguracoes();

            if (
                data !== dataSelecionada ||
                horario !== horarioSelecionado
            ) {
                return;
            }

            const duracao =
                obterDuracaoServico();

            const inicio =
                horarioParaMinutos(horario);

            const valido =
                dataDentroDoLimite(data) &&
                horarioCabeNoExpediente(
                    data,
                    horario,
                    duracao
                ) &&
                horarioSegueIntervalo(
                    data,
                    horario
                ) &&
                !horarioJaPassou(
                    data,
                    horario
                );

            if (!valido) {
                alert(
                    "Este horário não atende mais às regras de funcionamento."
                );

                atualizarLista = true;
                return;
            }

            const ocupados =
                await consultarOcupados(data);

            if (
                data !== dataSelecionada ||
                horario !== horarioSelecionado
            ) {
                return;
            }

            if (
                horarioJaPassou(
                    data,
                    horario
                ) ||
                horarioOcupado(
                    inicio,
                    duracao,
                    ocupados
                )
            ) {
                alert(
                    "Este horário não está mais disponível. Escolha outro."
                );

                atualizarLista = true;
                return;
            }

            const temporario = {
                servico: {
                    id: servicoSelecionado.id,
                    nome: servicoSelecionado.nome,
                    preco: servicoSelecionado.preco,
                    duracao
                },
                data,
                horario
            };

            localStorage.setItem(
                CHAVE_TEMPORARIA,
                JSON.stringify(temporario)
            );

            window.location.href =
                "confirmacao.html";

        } catch (erro) {
            console.error(
                "Erro ao continuar:",
                erro
            );

            alert(
                "Não foi possível verificar o horário. Confira sua conexão e tente novamente."
            );

            // Não permite continuar com uma
            // disponibilidade não confirmada.
            limparSelecao();

        } finally {
            carregando = false;

            elementos.continuar.textContent =
                "Próximo →";

            if (atualizarLista) {
                await atualizarData();
            } else {
                atualizarBotao();
            }
        }
    }

    // ======================================
    // 13. INICIALIZAÇÃO
    // ======================================

    async function iniciarCalendario() {
        try {
            const obrigatorios = [
                elementos.nomeServico,
                elementos.precoServico,
                elementos.data,
                elementos.funcionamento,
                elementos.lista,
                elementos.resumoData,
                elementos.resumoHorario,
                elementos.continuar
            ];

            if (
                obrigatorios.some(
                    elemento => !elemento
                )
            ) {
                throw new Error(
                    "Elementos do calendário não encontrados."
                );
            }

            elementos.continuar.disabled = true;
            elementos.data.disabled = true;

            localStorage.removeItem(
                CHAVE_TEMPORARIA
            );

            exibirMensagem(
                elementos.mensagemHorario,
                "Carregando calendário..."
            );

            // Carrega as configurações antes
            // de validar o serviço.
            configuracoes =
                await carregarConfiguracoes();

            await carregarServico();

            const hoje = new Date();

            elementos.data.min = dataLocal(
                hoje
            );

            elementos.data.max = dataLocal(
                adicionarDias(
                    hoje,
                    LIMITE_DIAS
                )
            );

            elementos.data.addEventListener(
                "change",
                atualizarData
            );

            elementos.continuar.addEventListener(
                "click",
                continuar
            );

            elementos.data.disabled = false;

            exibirMensagem(
                elementos.mensagemHorario,
                "Escolha uma data para consultar os horários."
            );

            console.log(
                "Calendário integrado ao Supabase!"
            );

        } catch (erro) {
            console.error(
                "Erro ao iniciar calendário:",
                erro
            );

            elementos.continuar.disabled = true;

            if (elementos.data) {
                elementos.data.disabled = true;
            }

            alert(
                "Não foi possível carregar o calendário. " +
                erro.message
            );
        }
    }

    iniciarCalendario();

})();
