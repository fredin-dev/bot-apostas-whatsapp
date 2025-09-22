const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const http = require('http');

// Servidor web simples para o Render
const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    
    const status = {
        bot: 'WhatsApp Bot Apostas',
        status: 'Online',
        uptime: process.uptime(),
        usuarios_ativos: Object.keys(userData).length,
        timestamp: new Date().toISOString()
    };
    
    res.end(JSON.stringify(status, null, 2));
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`🌐 Servidor rodando na porta ${PORT}`);
    log(`Servidor web iniciado na porta ${PORT}`);
});

// Configurações do WhatsApp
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
        ],
        timeout: 60000
    }
});

// Arquivos de dados
const DATA_FILE = 'apostas_data.json';
const LOG_FILE = 'bot.log';

// Criar pastas necessárias
try {
    if (!fs.existsSync('backups')) {
        fs.mkdirSync('backups');
    }
} catch (error) {
    console.log('Aviso: Não foi possível criar pasta backups');
}

// Sistema de logs
function log(message, type = 'INFO') {
    const timestamp = new Date().toLocaleString('pt-BR');
    const logMessage = `[${timestamp}] [${type}] ${message}`;
    
    console.log(logMessage);
    
    try {
        fs.appendFileSync(LOG_FILE, logMessage + '\n');
    } catch (error) {
        // Ignorar erros de log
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

// Salvar dados
function saveData() {
    try {
        fs.writeFileSync(DATA_FILE, JSON.stringify(userData, null, 2));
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
            estatisticas: {
                total_apostas: 0,
                primeiro_registro: new Date().toISOString(),
                ultimo_acesso: new Date().toISOString()
            }
        };
        log(`Novo usuário registrado: ${userId}`);
    }
    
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
                   '• `Basquete - 100,00 - g`';
        }
        
        const nicho = match[1].trim();
        const valorStr = match[2].replace(',', '.');
        const valor = parseFloat(valorStr);
        const resultado = match[3].toLowerCase();
        
        if (isNaN(valor) || valor <= 0) {
            return '❌ Valor inválido! Use apenas números positivos.';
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
            timestamp: Date.now()
        };
        
        userData[userId].apostas.push(aposta);
        userData[userId].estatisticas.total_apostas++;
        
        // Atualizar estatísticas por nicho
        if (!userData[userId].nichos[nicho]) {
            userData[userId].nichos[nicho] = {
                total: 0,
                ganhos: 0,
                perdas: 0,
                quantidade: 0
            };
        }
        
        const nichoData = userData[userId].nichos[nicho];
        nichoData.total += valorFinal;
        nichoData.quantidade++;
        
        if (isGanho) {
            nichoData.ganhos += valor;
        } else {
            nichoData.perdas += valor;
        }
        
        saveData();
        
        const emoji = isGanho ? '✅' : '❌';
        const sinal = isGanho ? '+' : '-';
        
        log(`Aposta registrada - Usuário: ${userId}, Nicho: ${nicho}, Valor: ${valorFinal}`);
        
        return `${emoji} *Aposta registrada!*\n\n` +
               `🎯 *Nicho:* ${nicho}\n` +
               `💰 *Valor:* ${sinal}R$ ${valor.toFixed(2)}\n` +
               `📊 *Resultado:* ${aposta.resultado}\n\n` +
               `📈 *Total no nicho:* R$ ${nichoData.total.toFixed(2)}\n` +
               `🎲 *Apostas no nicho:* ${nichoData.quantidade}`;
               
    } catch (error) {
        log(`Erro ao processar aposta: ${error.message}`, 'ERROR');
        return '❌ Erro interno. Tente novamente.';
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
            default:
                return '❌ Período inválido! Use: diario, semanal ou mensal';
        }
        
        const apostasPeríodo = userData[userId].apostas.filter(aposta => 
            new Date(aposta.data) >= dataInicio
        );
        
        if (apostasPeríodo.length === 0) {
            return `📊 *RELATÓRIO ${tituloPeriodo}*\n\n❌ Nenhuma aposta encontrada.`;
        }
        
        // Agrupar por nicho
        const nichosPeriodo = {};
        apostasPeríodo.forEach(aposta => {
            if (!nichosPeriodo[aposta.nicho]) {
                nichosPeriodo[aposta.nicho] = {
                    quantidade: 0,
                    total: 0,
                    ganhos: 0,
                    perdas: 0
                };
            }
            
            nichosPeriodo[aposta.nicho].quantidade++;
            nichosPeriodo[aposta.nicho].total += aposta.valor_final;
            
            if (aposta.valor_final > 0) {
                nichosPeriodo[aposta.nicho].ganhos += aposta.valor_final;
            } else {
                nichosPeriodo[aposta.nicho].perdas += Math.abs(aposta.valor_final);
            }
        });
        
        let relatorio = `📊 *RELATÓRIO ${tituloPeriodo}*\n`;
        relatorio += `📅 ${dataInicio.toLocaleDateString('pt-BR')}\n\n`;
        
        let saldoTotal = 0;
        let totalApostas = 0;
        
        Object.entries(nichosPeriodo).forEach(([nicho, dados]) => {
            const emoji = dados.total >= 0 ? '🟢' : '🔴';
            relatorio += `${emoji} *${nicho}*\n`;
            relatorio += `   📊 Apostas: ${dados.quantidade}\n`;
            relatorio += `   💰 Saldo: R$ ${dados.total.toFixed(2)}\n`;
            relatorio += `   ✅ Ganhos: R$ ${dados.ganhos.toFixed(2)}\n`;
            relatorio += `   ❌ Perdas: R$ ${dados.perdas.toFixed(2)}\n\n`;
            
            saldoTotal += dados.total;
            totalApostas += dados.quantidade;
        });
        
        relatorio += `📈 *RESUMO GERAL*\n`;
        relatorio += `🎲 Total: ${totalApostas} apostas\n`;
        relatorio += `💰 *Saldo: R$ ${saldoTotal.toFixed(2)}*\n\n`;
        
        const status = saldoTotal >= 0 ? '🟢 LUCRO' : '🔴 PREJUÍZO';
        relatorio += `${status}`;
        
        return relatorio;
        
    } catch (error) {
        log(`Erro ao gerar relatório: ${error.message}`, 'ERROR');
        return '❌ Erro ao gerar relatório.';
    }
}

// Menu de ajuda
function menuAjuda() {
    return `🤖 *BOT CONTROLE DE APOSTAS*\n\n` +
           `📝 *COMO REGISTRAR:*\n` +
           `\`Nicho - Valor - Resultado\`\n\n` +
           `💡 *EXEMPLOS:*\n` +
           `• \`Futebol - 27,90 - ganho\`\n` +
           `• \`Tennis - 15,50 - perda\`\n` +
           `• \`Basquete - 100.00 - g\`\n\n` +
           `📊 *RELATÓRIOS:*\n` +
           `• \`/relatorio diario\`\n` +
           `• \`/relatorio semanal\`\n` +
           `• \`/relatorio mensal\`\n\n` +
           `❓ Digite \`/ajuda\` para ver este menu\n\n` +
           `🤖 *Bot Online 24/7 no Render*`;
}

// Eventos do cliente
client.on('qr', (qr) => {
    console.log('🔄 QR Code recebido! Escaneie com o WhatsApp:');
    console.log('========================================');
    qrcode.generate(qr, { small: true });
    console.log('========================================');
    console.log('📱 Abra WhatsApp → Menu → Aparelhos conectados → Conectar aparelho');
    log('QR Code gerado para conexão');
});

client.on('ready', () => {
    console.log('✅ Bot conectado com sucesso!');
    console.log('🚀 Bot WhatsApp rodando no Render');
    console.log(`🌐 Status disponível em: https://bot-apostas.onrender.com (ou sua URL)`);
    log('Bot inicializado com sucesso');
});

client.on('disconnected', (reason) => {
    log(`Bot desconectado: ${reason}`, 'WARN');
    console.log('⚠️ Bot desconectado:', reason);
    console.log('🔄 Tentando reconectar...');
});

client.on('auth_failure', (msg) => {
    log(`Falha na autenticação: ${msg}`, 'ERROR');
    console.log('❌ Falha na autenticação:', msg);
});

// Processar mensagens
client.on('message', async (message) => {
    // Ignorar grupos e mensagens próprias
    if (message.from.endsWith('@g.us') || message.fromMe) {
        return;
    }
    
    const userId = message.from;
    const texto = message.body.trim();
    
    try {
        let resposta = '';
        
        if (texto.toLowerCase() === '/start' || texto.toLowerCase() === '/ajuda') {
            resposta = menuAjuda();
        }
        else if (texto.toLowerCase().startsWith('/relatorio')) {
            const partes = texto.split(' ');
            const periodo = partes[1] || 'diario';
            resposta = gerarRelatorio(userId, periodo.toLowerCase());
        }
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
        else if (texto.toLowerCase().includes('saldo')) {
            resposta = gerarRelatorio(userId, 'mensal');
        }
        else {
            resposta = '❓ Não entendi. Digite `/ajuda` para ver os comandos.';
        }
        
        await message.reply(resposta);
        log(`Mensagem processada - Usuário: ${userId.substring(0, 15)}...`);
        
    } catch (error) {
        log(`Erro ao processar mensagem: ${error.message}`, 'ERROR');
        try {
            await message.reply('❌ Erro interno. Tente novamente.');
        } catch (replyError) {
            log(`Erro ao enviar resposta: ${replyError.message}`, 'ERROR');
        }
    }
});

// Tratamento de erros
process.on('unhandledRejection', (reason, promise) => {
    log(`Unhandled Rejection: ${reason}`, 'ERROR');
});

process.on('uncaughtException', (error) => {
    log(`Uncaught Exception: ${error.message}`, 'ERROR');
    saveData();
});

// Inicializar
log('Iniciando bot do WhatsApp no Render...');
console.log('🚀 Iniciando bot do WhatsApp...');
console.log('🌐 Servidor web + WhatsApp Bot');

client.initialize().catch(error => {
    console.error('Erro ao inicializar:', error);
    log(`Erro na inicialização: ${error.message}`, 'ERROR');
});
