const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const path = require('path');

// Configurações para hospedagem
const client = new Client({
    authStrategy: new LocalAuth({
        dataPath: './auth_data'
    }),
    puppeteer: {
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--disable-gpu',
            '--disable-web-security',
            '--disable-features=VizDisplayCompositor'
        ]
    }
});

// Arquivos de dados
const DATA_FILE = 'apostas_data.json';
const LOG_FILE = 'bot.log';

// Criar pastas necessárias
if (!fs.existsSync('backups')) {
    fs.mkdirSync('backups');
}

// Sistema de logs
function log(message, type = 'INFO') {
    const timestamp = new Date().toLocaleString('pt-BR');
    const logMessage = `[${timestamp}] [${type}] ${message}`;
    
    console.log(logMessage);
    
    try {
        fs.appendFileSync(LOG_FILE, logMessage + '\n');
    } catch (error) {
        console.error('Erro ao escrever log:', error);
    }
}

// Carregar dados existentes
let userData = {};
try {
    if (fs.existsSync(DATA_FILE)) {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        userData = JSON.parse(data);
        log(`Dados carregados: ${Object.keys(userData).length} usuários`);
    }
} catch (error) {
    log(`Erro ao carregar dados: ${error.message}`, 'ERROR');
    userData = {};
}

// Salvar dados com backup
function saveData() {
    try {
        // Backup do arquivo atual
        if (fs.existsSync(DATA_FILE)) {
            const backupName = `backup_${Date.now()}.json`;
            fs.copyFileSync(DATA_FILE, `backups/${backupName}`);
        }
        
        // Salvar novos dados
        fs.writeFileSync(DATA_FILE, JSON.stringify(userData, null, 2));
        
        // Limpar backups antigos (manter apenas os últimos 20)
        const backupFiles = fs.readdirSync('backups/')
            .filter(file => file.startsWith('backup_'))
            .sort();
            
        while (backupFiles.length > 20) {
            const oldBackup = backupFiles.shift();
            fs.unlinkSync(`backups/${oldBackup}`);
        }
        
        log('Dados salvos com sucesso');
    } catch (error) {
        log(`Erro ao salvar dados: ${error.message}`, 'ERROR');
    }
}

// Função para inicializar usuário
function initUser(userId) {
    if (!userData[userId]) {
        userData[userId] = {
            apostas: [],
            nichos: {},
            configuracoes: {
                timezone: 'America/Sao_Paulo',
                formato_moeda: 'BRL'
            },
            estatisticas: {
                total_apostas: 0,
                primeiro_registro: new Date().toISOString(),
                ultimo_acesso: new Date().toISOString()
            }
        };
        log(`Novo usuário registrado: ${userId}`);
    }
    
    // Atualizar último acesso
    userData[userId].estatisticas.ultimo_acesso = new Date().toISOString();
}

// Função para processar aposta
function processarAposta(userId, mensagem) {
    try {
        const regex = /^(.+?)\s*-\s*(\d+(?:[,.]\d{2})?)\s*-\s*(ganho|perda|win|loss|g|p)$/i;
        const match = mensagem.match(regex);
        
        if (!match) {
            return '❌ *Formato inválido!*\n\n' +
                   '📝 *Formato correto:*\n' +
                   '`Nicho - Valor - Resultado`\n\n' +
                   '💡 *Exemplos:*\n' +
                   '• `Futebol - 27,90 - ganho`\n' +
                   '• `Tennis - 15.50 - perda`\n' +
                   '• `Basquete - 100,00 - g`\n\n' +
                   '📋 *Resultados aceitos:* ganho, perda, win, loss, g, p';
        }
        
        const nicho = match[1].trim();
        const valorStr = match[2].replace(',', '.');
        const valor = parseFloat(valorStr);
        const resultado = match[3].toLowerCase();
        
        if (isNaN(valor) || valor <= 0) {
            return '❌ Valor inválido! Use apenas números positivos.';
        }
        
        if (nicho.length > 50) {
            return '❌ Nome do nicho muito longo! Máximo 50 caracteres.';
        }
        
        const isGanho = ['ganho', 'win', 'g'].includes(resultado);
        const valorFinal = isGanho ? valor : -valor;
        
        initUser(userId);
        
        const aposta = {
            id: Date.now(),
            nicho,
            valor_original: valor,
            valor_final: valorFinal,
            resultado: isGanho ? 'Ganho' : 'Perda',
            data: new Date().toISOString(),
            timestamp: Date.now(),
            ip: 'bot_whatsapp'
        };
        
        userData[userId].apostas.push(aposta);
        userData[userId].estatisticas.total_apostas++;
        
        // Atualizar estatísticas por nicho
        if (!userData[userId].nichos[nicho]) {
            userData[userId].nichos[nicho] = {
                total: 0,
                ganhos: 0,
                perdas: 0,
                quantidade: 0,
                roi: 0,
                melhor_resultado: 0,
                pior_resultado: 0
            };
        }
        
        const nichoData = userData[userId].nichos[nicho];
        nichoData.total += valorFinal;
        nichoData.quantidade++;
        
        if (isGanho) {
            nichoData.ganhos += valor;
            if (valor > nichoData.melhor_resultado) {
                nichoData.melhor_resultado = valor;
            }
        } else {
            nichoData.perdas += valor;
            if (valor > Math.abs(nichoData.pior_resultado)) {
                nichoData.pior_resultado = -valor;
            }
        }
        
        // Calcular ROI
        if (nichoData.perdas > 0) {
            nichoData.roi = ((nichoData.ganhos - nichoData.perdas) / nichoData.perdas * 100);
        }
        
        saveData();
        
        const emoji = isGanho ? '✅' : '❌';
        const sinal = isGanho ? '+' : '-';
        
        log(`Aposta registrada - Usuário: ${userId}, Nicho: ${nicho}, Valor: ${valorFinal}`);
        
        return `${emoji} *Aposta registrada com sucesso!*\n\n` +
               `🎯 *Nicho:* ${nicho}\n` +
               `💰 *Valor:* ${sinal}R$ ${valor.toFixed(2)}\n` +
               `📊 *Resultado:* ${aposta.resultado}\n` +
               `📅 *Data:* ${new Date().toLocaleDateString('pt-BR')}\n\n` +
               `📈 *Total no nicho:* R$ ${nichoData.total.toFixed(2)}\n` +
               `🎲 *Apostas no nicho:* ${nichoData.quantidade}`;
               
    } catch (error) {
        log(`Erro ao processar aposta: ${error.message}`, 'ERROR');
        return '❌ Erro interno. Tente novamente em alguns segundos.';
    }
}

// Função para gerar relatório
function gerarRelatorio(userId, periodo) {
    try {
        initUser(userId);
        
        const agora = new Date();
        let dataInicio;
        let tituloPeriodo;
        
        switch(periodo) {
            case 'diario':
            case 'hoje':
            case 'd':
                dataInicio = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
                tituloPeriodo = 'DIÁRIO';
                break;
            case 'semanal':
            case 'semana':
            case 's':
                const diasAtras = agora.getDay() === 0 ? 6 : agora.getDay() - 1;
                dataInicio = new Date(agora - diasAtras * 24 * 60 * 60 * 1000);
                dataInicio.setHours(0, 0, 0, 0);
                tituloPeriodo = 'SEMANAL';
                break;
            case 'mensal':
            case 'mes':
            case 'm':
                dataInicio = new Date(agora.getFullYear(), agora.getMonth(), 1);
                tituloPeriodo = 'MENSAL';
                break;
            case 'geral':
            case 'total':
            case 'tudo':
                dataInicio = new Date(0);
                tituloPeriodo = 'GERAL';
                break;
            default:
                return '❌ Período inválido!\n\n' +
                       '📊 *Períodos disponíveis:*\n' +
                       '• `/relatorio diario` ou `/relatorio d`\n' +
                       '• `/relatorio semanal` ou `/relatorio s`\n' +
                       '• `/relatorio mensal` ou `/relatorio m`\n' +
                       '• `/relatorio geral`';
        }
        
        const apostasPeríodo = userData[userId].apostas.filter(aposta => 
            new Date(aposta.data) >= dataInicio
        );
        
        if (apostasPeríodo.length === 0) {
            return `📊 *RELATÓRIO ${tituloPeriodo}*\n\n` +
                   `❌ Nenhuma aposta encontrada no período.\n\n` +
                   `💡 *Dica:* Registre apostas usando:\n` +
                   `\`Nicho - Valor - Resultado\``;
        }
        
        // Agrupar por nicho
        const nichosPeriodo = {};
        let totalGanhos = 0;
        let totalPerdas = 0;
        
        apostasPeríodo.forEach(aposta => {
            if (!nichosPeriodo[aposta.nicho]) {
                nichosPeriodo[aposta.nicho] = {
                    quantidade: 0,
                    total: 0,
                    ganhos: 0,
                    perdas: 0,
                    apostas_ganhas: 0,
                    apostas_perdidas: 0
                };
            }
            
            const nicho = nichosPeriodo[aposta.nicho];
            nicho.quantidade++;
            nicho.total += aposta.valor_final;
            
            if (aposta.valor_final > 0) {
                nicho.ganhos += aposta.valor_final;
                nicho.apostas_ganhas++;
                totalGanhos += aposta.valor_final;
            } else {
                nicho.perdas += Math.abs(aposta.valor_final);
                nicho.apostas_perdidas++;
                totalPerdas += Math.abs(aposta.valor_final);
            }
        });
        
        let relatorio = `📊 *RELATÓRIO ${tituloPeriodo}*\n`;
        relatorio += `📅 *Período:* ${dataInicio.toLocaleDateString('pt-BR')} até hoje\n`;
        relatorio += `⏰ *Gerado em:* ${agora.toLocaleString('pt-BR')}\n\n`;
        
        relatorio += `━━━━━━━━━━━━━━━━━━━━━━\n\n`;
        
        let saldoTotal = 0;
        let totalApostas = 0;
        let totalGanhasGeral = 0;
        let totalPerdidasGeral = 0;
        
        // Ordenar nichos por saldo (maior para menor)
        const nichosOrdenados = Object.entries(nichosPeriodo)
            .sort(([,a], [,b]) => b.total - a.total);
        
        nichosOrdenados.forEach(([nicho, dados], index) => {
            const taxa_acerto = ((dados.apostas_ganhas / dados.quantidade) * 100).toFixed(1);
            const emoji_nicho = dados.total >= 0 ? '🟢' : '🔴';
            
            relatorio += `${emoji_nicho} *${nicho}*\n`;
            relatorio += `   📊 Apostas: ${dados.quantidade} (${dados.apostas_ganhas}G/${dados.apostas_perdidas}P)\n`;
            relatorio += `   🎯 Taxa de acerto: ${taxa_acerto}%\n`;
            relatorio += `   💰 Saldo: R$ ${dados.total.toFixed(2)}\n`;
            relatorio += `   ✅ Ganhos: R$ ${dados.ganhos.toFixed(2)}\n`;
            relatorio += `   ❌ Perdas: R$ ${dados.perdas.toFixed(2)}\n`;
            
            if (index < nichosOrdenados.length - 1) {
                relatorio += '\n';
            }
            
            saldoTotal += dados.total;
            totalApostas += dados.quantidade;
            totalGanhasGeral += dados.apostas_ganhas;
            totalPerdidasGeral += dados.apostas_perdidas;
        });
        
        relatorio += `\n━━━━━━━━━━━━━━━━━━━━━━\n\n`;
        
        relatorio += `📈 *RESUMO GERAL*\n`;
        relatorio += `🎲 Total de Apostas: ${totalApostas}\n`;
        relatorio += `✅ Apostas Ganhas: ${totalGanhasGeral}\n`;
        relatorio += `❌ Apostas Perdidas: ${totalPerdidasGeral}\n`;
        
        const taxaAcertoGeral = totalApostas > 0 ? ((totalGanhasGeral / totalApostas) * 100).toFixed(1) : 0;
        relatorio += `🎯 Taxa de Acerto Geral: ${taxaAcertoGeral}%\n\n`;
        
        relatorio += `💵 Total Ganho: R$ ${totalGanhos.toFixed(2)}\n`;
        relatorio += `💸 Total Perdido: R$ ${totalPerdas.toFixed(2)}\n`;
        relatorio += `💰 *Saldo Final: R$ ${saldoTotal.toFixed(2)}*\n\n`;
        
        const cor = saldoTotal >= 0 ? '🟢' : '🔴';
        const status = saldoTotal >= 0 ? 'LUCRO' : 'PREJUÍZO';
        relatorio += `${cor} *STATUS: ${status}*`;
        
        if (saldoTotal >= 0) {
            relatorio += ' 🚀';
        } else {
            relatorio += ' 📉';
        }
        
        log(`Relatório ${periodo} gerado para usuário: ${userId}`);
        
        return relatorio;
        
    } catch (error) {
        log(`Erro ao gerar relatório: ${error.message}`, 'ERROR');
        return '❌ Erro ao gerar relatório. Tente novamente.';
    }
}

// Menu de ajuda atualizado
function menuAjuda() {
    return `🤖 *BOT CONTROLE DE APOSTAS* 🎯\n\n` +
           `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
           `📝 *COMO REGISTRAR APOSTAS:*\n` +
           `\`Nicho - Valor - Resultado\`\n\n` +
           `💡 *EXEMPLOS:*\n` +
           `• \`Futebol - 27,90 - ganho\`\n` +
           `• \`Tennis - 15,50 - perda\`\n` +
           `• \`Basquete - 100.00 - win\`\n` +
           `• \`eSports - 50,75 - g\`\n\n` +
           `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
           `📊 *RELATÓRIOS DISPONÍVEIS:*\n` +
           `• \`/relatorio diario\` ou \`/relatorio d\`\n` +
           `• \`/relatorio semanal\` ou \`/relatorio s\`\n` +
           `• \`/relatorio mensal\` ou \`/relatorio m\`\n` +
           `• \`/relatorio geral\` - Histórico completo\n\n` +
           `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
           `🔧 *OUTROS COMANDOS:*\n` +
           `• \`/status\` - Status do bot\n` +
           `• \`/backup\` - Backup dos seus dados\n` +
           `• \`/limpar\` - Limpar dados (cuidado!)\n` +
           `• \`/ajuda\` - Este menu\n\n` +
           `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
           `💬 *RESULTADOS ACEITOS:*\n` +
           `✅ ganho, win, g\n` +
           `❌ perda, loss, p\n\n` +
           `🕐 *Bot Online 24/7* | Dados seguros 🔒`;
}

// Função para status do bot
function statusBot(userId) {
    initUser(userId);
    
    const usuario = userData[userId];
    const totalApostas = usuario.apostas.length;
    const saldoTotal = usuario.apostas.reduce((total, aposta) => total + aposta.valor_final, 0);
    
    const hoje = new Date().toDateString();
    const apostasHoje = usuario.apostas.filter(aposta => 
        new Date(aposta.data).toDateString() === hoje
    ).length;
    
    const uptime = process.uptime();
    const horas = Math.floor(uptime / 3600);
    const minutos = Math.floor((uptime % 3600) / 60);
    
    return `🤖 *STATUS DO BOT*\n\n` +
           `🟢 *Online e funcionando*\n` +
           `⏱️ *Uptime:* ${horas}h ${minutos}min\n\n` +
           `━━━━━━━━━━━━━━━━━━━━━━\n\n` +
           `👤 *SUAS ESTATÍSTICAS:*\n` +
           `📊 Total de Apostas: ${totalApostas}\n` +
           `📅 Apostas Hoje: ${apostasHoje}\n` +
           `💰 Saldo Total: R$ ${saldoTotal.toFixed(2)}\n` +
           `🎯 Nichos Ativos: ${Object.keys(usuario.nichos).length}\n\n` +
           `📅 *Primeiro Registro:* ${new Date(usuario.estatisticas.primeiro_registro).toLocaleDateString('pt-BR')}\n` +
           `🕐 *Último Acesso:* ${new Date(usuario.estatisticas.ultimo_acesso).toLocaleString('pt-BR')}`;
}

// Função para backup dos dados do usuário
function backupUsuario(userId) {
    try {
        initUser(userId);
        
        const dadosUsuario = {
            backup_data: new Date().toISOString(),
            usuario_id: userId,
            dados: userData[userId]
        };
        
        const backup = JSON.stringify(dadosUsuario, null, 2);
        const filename = `backup_usuario_${userId.replace(/[^a-zA-Z0-9]/g, '')}_${Date.now()}.json`;
        
        // Salvar backup
        fs.writeFileSync(`backups/${filename}`, backup);
        
        log(`Backup criado para usuário ${userId}: ${filename}`);
        
        return `✅ *BACKUP CRIADO COM SUCESSO!*\n\n` +
               `📁 *Arquivo:* ${filename}\n` +
               `📊 *Apostas incluídas:* ${userData[userId].apostas.length}\n` +
               `📅 *Data:* ${new Date().toLocaleString('pt-BR')}\n\n` +
               `💾 Seus dados estão seguros!`;
               
    } catch (error) {
        log(`Erro ao criar backup para usuário ${userId}: ${error.message}`, 'ERROR');
        return '❌ Erro ao criar backup. Tente novamente.';
    }
}

// Sistema de monitoramento de saúde
setInterval(async () => {
    try {
        const memoryUsage = process.memoryUsage();
        const memoryMB = Math.round(memoryUsage.heapUsed / 1024 / 1024);
        
        log(`Monitor - Usuários ativos: ${Object.keys(userData).length}, Memória: ${memoryMB}MB`);
        
        // Verificar estado da conexão
        const state = await client.getState();
        if (state !== 'CONNECTED') {
            log(`AVISO: Estado da conexão: ${state}`, 'WARN');
        }
        
        // Backup automático a cada 6 horas
        const agora = new Date();
        if (agora.getMinutes() === 0 && agora.getHours() % 6 === 0) {
            saveData();
            log('Backup automático realizado');
        }
        
    } catch (error) {
        log(`Erro no monitoramento: ${error.message}`, 'ERROR');
    }
}, 5 * 60 * 1000); // A cada 5 minutos

// Eventos do cliente
client.on('qr', (qr) => {
    console.log('🔄 QR Code recebido, escaneie com o WhatsApp:');
    qrcode.generate(qr, { small: true });
    log('QR Code gerado para conexão');
});

client.on('ready', () => {
    console.log('✅ Bot está pronto e conectado ao WhatsApp!');
    log('Bot inicializado com sucesso');
});

client.on('disconnected', (reason) => {
    log(`Bot desconectado: ${reason}`, 'WARN');
    console.log('⚠️ Bot desconectado. Motivo:', reason);
});

client.on('auth_failure', (msg) => {
    log(`Falha na autenticação: ${msg}`, 'ERROR');
    console.log('❌ Falha na autenticação:', msg);
});

// Função principal para processar mensagens
client.on('message', async (message) => {
    const userId = message.from;
    const texto = message.body.trim();
    
    // Ignorar mensagens de grupos (opcional)
    if (message.from.endsWith('@g.us')) {
        return; // Descomente esta linha se quiser ignorar grupos
    }
    
    // Ignorar mensagens próprias
    if (message.fromMe) {
        return;
    }
    
    try {
        let resposta = '';
        
        // Comandos principais
        if (texto.toLowerCase() === '/start' || texto.toLowerCase() === '/ajuda' || texto.toLowerCase() === '/help') {
            resposta = menuAjuda();
        }
        else if (texto.toLowerCase().startsWith('/relatorio')) {
            const partes = texto.split(' ');
            const periodo = partes[1] || 'diario';
            resposta = gerarRelatorio(userId, periodo.toLowerCase());
        }
        else if (texto.toLowerCase() === '/status') {
            resposta = statusBot(userId);
        }
        else if (texto.toLowerCase() === '/backup') {
            resposta = backupUsuario(userId);
        }
        else if (texto.toLowerCase() === '/limpar') {
            resposta = '⚠️ *ATENÇÃO: COMANDO PERIGOSO*\n\n' +
                      'Este comando apaga TODOS os seus dados!\n' +
                      'Para confirmar, digite:\n' +
                      '`/confirmar-limpeza-dados`\n\n' +
                      '💡 Use `/backup` antes se necessário.';
        }
        else if (texto.toLowerCase() === '/confirmar-limpeza-dados') {
            if (userData[userId]) {
                delete userData[userId];
                saveData();
                resposta = '🗑️ *DADOS APAGADOS COM SUCESSO*\n\n' +
                          'Todos os seus registros foram removidos.\n' +
                          'Digite `/ajuda` para começar novamente.';
                log(`Dados apagados para usuário: ${userId}`);
            } else {
                resposta = '❌ Nenhum dado encontrado para apagar.';
            }
        }
        // Detectar formato de aposta
        else if (texto.includes('-') && (
            texto.toLowerCase().includes('ganho') || 
            texto.toLowerCase().includes('perda') || 
            texto.toLowerCase().includes('win') || 
            texto.toLowerCase().includes('loss') ||
            texto.toLowerCase().includes(' g ') ||
            texto.toLowerCase().includes(' p ') ||
            texto.toLowerCase().endsWith(' g') ||
            texto.toLowerCase().endsWith(' p')
        )) {
            resposta = processarAposta(userId, texto);
        }
        // Comandos rápidos
        else if (texto.toLowerCase().includes('saldo') || texto.toLowerCase().includes('resumo')) {
            resposta = gerarRelatorio(userId, 'mensal');
        }
        else if (texto.toLowerCase() === 'hoje') {
            resposta = gerarRelatorio(userId, 'diario');
        }
        else if (texto.toLowerCase() === 'semana') {
            resposta = gerarRelatorio(userId, 'semanal');
        }
        else if (texto.toLowerCase() === 'mes' || texto.toLowerCase() === 'mês') {
            resposta = gerarRelatorio(userId, 'mensal');
        }
        // Mensagem de erro amigável
        else {
            resposta = '❓ *Não entendi sua mensagem.*\n\n' +
                      '💡 *Comandos disponíveis:*\n' +
                      '• Digite `/ajuda` para ver todos os comandos\n' +
                      '• Para registrar: `Nicho - Valor - Resultado`\n' +
                      '• Para relatório: `/relatorio diario`\n\n' +
                      '🤖 Estou aqui para ajudar!';
        }
        
        // Enviar resposta
        await message.reply(resposta);
        
        log(`Mensagem processada - Usuário: ${userId}, Comando: ${texto.substring(0, 50)}...`);
        
    } catch (error) {
        log(`Erro ao processar mensagem de ${userId}: ${error.message}`, 'ERROR');
        
        try {
            await message.reply('❌ *Erro interno do bot.*\n\n' +
                              'Tente novamente em alguns segundos.\n' +
                              'Se o problema persistir, digite `/ajuda`');
        } catch (replyError) {
            log(`Erro ao enviar mensagem de erro: ${replyError.message}`, 'ERROR');
        }
    }
});

// Tratamento de sinais do sistema (para hospedagem)
process.on('SIGINT', () => {
    log('Recebido sinal SIGINT, encerrando bot...');
    saveData();
    client.destroy();
    process.exit(0);
});

process.on('SIGTERM', () => {
    log('Recebido sinal SIGTERM, encerrando bot...');
    saveData();
    client.destroy();
    process.exit(0);
});

// Tratamento de erros não capturados
process.on('unhandledRejection', (reason, promise) => {
    log(`Unhandled Rejection: ${reason}`, 'ERROR');
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
    log(`Uncaught Exception: ${error.message}`, 'ERROR');
    console.error('Uncaught Exception:', error);
    
    // Salvar dados antes de sair
    saveData();
    
    // Reiniciar o processo (funciona com PM2)
    process.exit(1);
});

// Inicializar o cliente
log('Iniciando bot do WhatsApp...');
console.log('🚀 Iniciando bot do WhatsApp...');
client.initialize();