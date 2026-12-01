import prisma from '../../config/database';
import { emeyDocumentService, RetrievedChunk } from './emey.document.service';
import { OFF_TOPIC_REFUSAL } from './emey.platform-knowledge';

const MAX_HISTORY_MESSAGES = 12;

export interface EmyChatTurn {
    role: 'user' | 'assistant';
    content: string;
}

export interface EmyChatResponse {
    reply: string;
    sources: string[];
    userMessageId?: string;
    assistantMessageId?: string;
    createdAt: string;
}

interface KnowledgeTopic {
    id: string;
    title: string;
    keywords: string[];
    response: string;
}

const PLATFORM_TOPICS: KnowledgeTopic[] = [
    {
        id: 'overview',
        title: 'EmyChat Overview',
        keywords: [
            'emychat', 'emeychat', 'what is emychat', 'what is emeychat',
            'about emychat', 'platform', 'overview', 'features',
            'capabilities', 'do for me', 'how does emychat work', 'crm',
            'omnichannel', 'help',
        ],
        response: [
            '**EmyChat** is an AI-powered WhatsApp Business & omnichannel customer communication, automation, and CRM platform.',
            '',
            'Here is what you can do in EmyChat:',
            '- **Dashboard**: Monitor workspace activity, active WhatsApp channels, message volume, and automation performance.',
            '- **Inbox**: Reply to customer WhatsApp messages in real time with text, media, tags, pinning, and archiving.',
            '- **Channels (WhatsApp)**: Connect WhatsApp numbers via QR code / Baileys session or Meta WhatsApp integration.',
            '- **Automation**: Build no-code reply flows with keyword triggers, welcome messages, delays, quick replies, and tags.',
            '- **Contacts & Analytics**: Manage contacts, tags, notes, and track messaging & automation metrics.',
            '- **Company Knowledge Docs**: Upload PDF, DOCX, TXT, MD, or CSV files in Settings so I can answer your company-specific questions privately.',
        ].join('\n'),
    },
    {
        id: 'dashboard',
        title: 'Dashboard',
        keywords: ['dashboard', 'overview screen', 'home', 'activity', 'summary'],
        response: [
            'The **Dashboard** gives you a live overview of your workspace:',
            '- Active WhatsApp channel connection status',
            '- Recent message volume and inbox activity',
            '- Automation execution performance',
            '- Quick navigation to Inbox, Channels, Automations, and Settings',
        ].join('\n'),
    },
    {
        id: 'inbox',
        title: 'Unified Inbox',
        keywords: [
            'inbox', 'chat', 'messages', 'reply', 'conversation', 'media',
            'voice', 'audio', 'pin', 'archive', 'unread', 'attachment',
        ],
        response: [
            'The **Inbox** is your unified real-time workspace for customer WhatsApp conversations:',
            '- View and reply to incoming messages instantly',
            '- Send & receive text, images, videos, audio voice notes, and documents',
            '- Organize chats with contact tags, pinning, archiving, and unread tracking',
        ].join('\n'),
    },
    {
        id: 'channels',
        title: 'WhatsApp Channels',
        keywords: [
            'channel', 'channels', 'whatsapp', 'qr', 'qr code', 'connect',
            'baileys', 'meta', 'link device', 'phone number', 'disconnected',
            'connecting', 'connected', 'scan',
        ],
        response: [
            'To connect and manage **WhatsApp Channels**:',
            '1. Open **Channels** from the left sidebar.',
            '2. Choose **Connect WhatsApp** (QR code / Baileys session or Meta WhatsApp integration).',
            '3. Scan the QR code from **WhatsApp → Linked Devices → Link a Device** on your phone.',
            '4. Track live status (`CONNECTING`, `CONNECTED`, `DISCONNECTED`), phone number, and profile details right from the Channels page.',
        ].join('\n'),
    },
    {
        id: 'automation',
        title: 'No-Code Automation',
        keywords: [
            'automation', 'automations', 'flow', 'flows', 'workflow', 'workflows',
            'trigger', 'triggers', 'keyword', 'welcome', 'fallback', 'step',
            'steps', 'delay', 'quick reply', 'quick replies', 'bot', 'auto reply',
            'auto-reply', 'dm_keyword', 'send_message', 'send_media', 'add_tag',
        ],
        response: [
            '**Automation** lets you build automated WhatsApp reply workflows without writing code:',
            '- **Triggers**: `DM_KEYWORD` (`EXACT`, `CONTAINS`, `STARTS_WITH`, `ALL`), `WELCOME_MESSAGE`, and `FALLBACK_DEFAULT`.',
            '- **Steps**: `SEND_MESSAGE`, `SEND_MEDIA`, `QUICK_REPLIES`, `DELAY`, and `ADD_TAG`.',
            '- **Monitoring**: View execution logs and run counters (`totalRuns`, `successRuns`, `failedRuns`) for every flow.',
        ].join('\n'),
    },
    {
        id: 'contacts',
        title: 'Contacts & CRM',
        keywords: ['contact', 'contacts', 'jid', 'customer', 'customers', 'notes', 'tag', 'tags'],
        response: [
            'In **Contacts**, you can manage your WhatsApp CRM:',
            '- View contact names, phone numbers, and WhatsApp JIDs',
            '- Organize customers with tags and internal notes',
            '- Check last interaction timestamps and jump straight to their conversation',
        ].join('\n'),
    },
    {
        id: 'analytics',
        title: 'Analytics',
        keywords: ['analytics', 'metrics', 'stats', 'statistics', 'report', 'reports', 'chart', 'performance'],
        response: [
            'The **Analytics** page helps you track:',
            '- Inbound and outbound messaging volume across channels',
            '- Customer engagement trends over 7, 30, or 90 days',
            '- Automation execution success and run statistics',
        ].join('\n'),
    },
    {
        id: 'billing',
        title: 'Billing, Pricing & Subscriptions',
        keywords: [
            'billing', 'pricing', 'plan', 'plans', 'subscription', 'subscriptions',
            'checkout', 'payment', 'pay', 'invoice', 'invoices', 'upgrade', 'cost',
        ],
        response: [
            'Under **Billing & Pricing**, you can:',
            '- Compare available subscription plans and billing frequencies',
            '- Complete checkout and payment verification',
            '- View your active subscription status and billing history',
        ].join('\n'),
    },
    {
        id: 'workspace',
        title: 'Workspaces',
        keywords: ['workspace', 'workspaces', 'create workspace', 'switch workspace', 'team'],
        response: [
            '**Workspaces** keep your channels, inbox, contacts, and automations organized:',
            '- Create a workspace during onboarding or anytime from the app shell',
            '- Switch between multiple workspaces seamlessly from the workspace selector',
        ].join('\n'),
    },
    {
        id: 'settings',
        title: 'Settings & Knowledge Documents',
        keywords: [
            'setting', 'settings', 'profile', 'theme', 'dark mode', 'light mode',
            'appearance', 'webhook', 'upload', 'document', 'documents', 'pdf',
            'docx', 'txt', 'knowledge', 'account',
        ],
        response: [
            'In **Settings**, you can manage:',
            '- **Account Profile**: View your name, email, and user ID.',
            '- **Workspace & Appearance**: Switch between Dark, Light, and System Default themes, and update your workspace name.',
            '- **WhatsApp Automation Webhook**: Copy your inbound webhook URL and check verification status.',
            '- **Company Knowledge Documents**: Upload, view, or delete private company files (`PDF`, `DOCX`, `TXT`, `MD`, `CSV`) so I can answer your company-specific questions.',
        ].join('\n'),
    },
];

const QUERY_STOP_WORDS = new Set([
    'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'of', 'to', 'in',
    'for', 'with', 'about', 'what', 'how', 'when', 'where', 'who', 'why', 'can',
    'do', 'does', 'my', 'our', 'your', 'this', 'that', 'are', 'was', 'were',
    'me', 'tell', 'please', 'explain', 'show', 'give', 'you', 'i', 'it',
]);

function normalizeText(s: string): string {
    return s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function extractKeywords(s: string): string[] {
    return normalizeText(s)
        .split(' ')
        .filter((t) => t.length > 1 && !QUERY_STOP_WORDS.has(t));
}

function isGreetingOrSmallTalk(message: string): string | null {
    const clean = normalizeText(message);
    if (!clean) return null;

    if (/^(hi|hello|hey|hii|hlo|yo|good morning|good afternoon|good evening|greetings)(\s+emy|\s+emey|\s+there)?$/.test(clean)) {
        return "Hello! I'm **Emy**, your EmyChat assistant. Ask me anything about EmyChat's features (WhatsApp Channels, Automations, Inbox, Analytics, Settings) or your uploaded company documents!";
    }

    if (/^(thanks|thank you|thx|ty|appreciate it|cool|great|awesome|ok|okay)$/.test(clean)) {
        return "You're welcome! Let me know if you need help with EmyChat or your company documents.";
    }

    if (/^(bye|goodbye|see you|cya)$/.test(clean)) {
        return 'Goodbye! Feel free to reach out anytime you need help with EmyChat.';
    }

    if (/^(who are you|what are you|what is your name|introduce yourself|how can you help|what can you do)$/.test(clean)) {
        return [
            "I'm **Emy**, the built-in AI support assistant for **EmyChat**.",
            '',
            'I can help you with:',
            '- Navigating and configuring EmyChat (WhatsApp Channels, Automations, Inbox, Contacts, Analytics, Billing, Settings)',
            '- Answering questions privately from your uploaded company documents (PDF, DOCX, TXT, MD, CSV)',
        ].join('\n');
    }

    return null;
}

function looksLikeCompanyDocQuestion(message: string): boolean {
    return /\b(company|business|policy|policies|procedure|procedures|internal|hr|refund|return|shipping|warranty|our product|our service|our price|our pricing|my doc|my document|my file|uploaded|knowledge base|pdf|docx|handbook|manual|sop|faq|leave|holiday|holidays|salary|hours|timing|timings|conduct|rules|details|overview)\b/i.test(
        message,
    );
}

function isBroadSummaryRequest(message: string): boolean {
    return /\b(summary|summarize|overview|what is in|contents of|all documents|my docs|my documents|about the company|about company|about this pdf|about the pdf|about my pdf|tell me about|explain this|what does it say)\b/i.test(
        message,
    ) || /^(what\s+about\s+(the|thre|our|my)?\s*(company|doc|document|pdf|file|policy)|tell\s+me\s+more)$/i.test(normalizeText(message));
}

function isAffirmativeFollowUp(message: string): boolean {
    const clean = normalizeText(message);
    return /^(yes|yeah|yep|sure|ok|okay|please|go ahead|tell me more|more|more details|continue|next|explain more)$/.test(
        clean,
    );
}

function isNoiseLine(line: string): boolean {
    const trimmed = line.trim();
    if (trimmed.length < 6) return true;
    if (/^--\s*\d+\s+of\s+\d+\s*--$/i.test(trimmed)) return true;
    if (/^page\s+\d+(\s+of\s+\d+)?$/i.test(trimmed)) return true;
    if (/page\s+\d+\s+of\s+\d+$/i.test(trimmed) && trimmed.length < 90) return true;
    if (/^(policy parameter|standard company rule|section|table of contents)$/i.test(trimmed)) return true;
    if (/^policy parameter\s+standard company rule$/i.test(trimmed)) return true;
    return false;
}

function extractCleanDocumentLines(chunks: RetrievedChunk[]): Array<{ text: string; fileName: string }> {
    const result: Array<{ text: string; fileName: string }> = [];
    const seen = new Set<string>();

    for (const chunk of chunks) {
        const rawLines = chunk.content
            .split(/\n+/)
            .map((l) => l.replace(/\s+/g, ' ').trim())
            .filter((l) => !isNoiseLine(l));

        for (const line of rawLines) {
            const key = line.toLowerCase();
            if (!seen.has(key)) {
                seen.add(key);
                result.push({ text: line, fileName: chunk.fileName });
            }
        }
    }
    return result;
}

function buildDocumentAnswer(
    query: string,
    chunks: RetrievedChunk[],
    isOverview = false,
): string {
    const uniqueFiles = Array.from(new Set(chunks.map((c) => c.fileName)));
    const fileLabel = uniqueFiles.join(', ');
    const lines = extractCleanDocumentLines(chunks);

    if (lines.length === 0) {
        const fallbackExcerpt = chunks[0].content.slice(0, 500).trim();
        return `Here is what I found in **${chunks[0].fileName}**:\n\n${fallbackExcerpt}`;
    }

    if (isOverview || isBroadSummaryRequest(query)) {
        // Group meaningful points cleanly, skipping pure short headings when followed by detail
        const highlights: string[] = [];
        for (let i = 0; i < lines.length && highlights.length < 8; i++) {
            const current = lines[i].text;
            const next = i + 1 < lines.length ? lines[i + 1].text : null;

            // Combine a short section heading with its immediately following explanation
            if (
                current.length < 48 &&
                !/[.!?]$/.test(current) &&
                next &&
                next.length > current.length
            ) {
                highlights.push(`- **${current}**: ${next}`);
                i++;
            } else if (current.length >= 18) {
                highlights.push(`- ${current}`);
            }
        }

        if (highlights.length === 0) {
            highlights.push(...lines.slice(0, 6).map((l) => `- ${l.text}`));
        }

        return [
            `Here is a clear overview from **${fileLabel}**:`,
            '',
            ...highlights,
            '',
            'Ask me about any specific topic (for example, leave policy, working hours, or company rules) and I will give you the exact details.',
        ].join('\n');
    }

    // Specific question: score each line + combine adjacent context when a heading or key matches
    const queryTokens = extractKeywords(query);
    const scoredBlocks: Array<{ text: string; score: number; index: number }> = [];

    for (let i = 0; i < lines.length; i++) {
        const current = lines[i].text;
        const lower = current.toLowerCase();
        let hits = 0;

        for (const token of queryTokens) {
            if (lower.includes(token)) {
                hits += 1;
            } else if (token.length >= 4 && lower.includes(token.slice(0, 4))) {
                hits += 0.6;
            }
        }

        if (hits > 0) {
            const next = i + 1 < lines.length ? lines[i + 1].text : null;
            const combined =
                current.length < 55 && !/[.!?]$/.test(current) && next
                    ? `**${current}**: ${next}`
                    : current;

            scoredBlocks.push({
                text: combined,
                score: queryTokens.length > 0 ? hits / queryTokens.length : hits,
                index: i,
            });
        }
    }

    scoredBlocks.sort((a, b) => b.score - a.score || a.index - b.index);

    const picked: string[] = [];
    const seen = new Set<string>();
    for (const block of scoredBlocks) {
        if (picked.length >= 5) break;
        if (!seen.has(block.text)) {
            seen.add(block.text);
            picked.push(block.text);
        }
    }

    if (picked.length === 0) {
        const fallbackLines = lines.slice(0, 5).map((l) => `- ${l.text}`);
        return `Here is the closest information I found in **${fileLabel}**:\n\n${fallbackLines.join('\n')}`;
    }

    return [
        `Based on **${fileLabel}**:`,
        '',
        ...picked.map((p) => `- ${p}`),
    ].join('\n');
}

function matchPlatformTopic(query: string): KnowledgeTopic | null {
    const cleanQuery = normalizeText(query);
    if (!cleanQuery) return null;

    let bestTopic: KnowledgeTopic | null = null;
    let bestScore = 0;

    for (const topic of PLATFORM_TOPICS) {
        let score = 0;
        for (const kw of topic.keywords) {
            if (cleanQuery === kw) {
                score += 5;
            } else if (cleanQuery.includes(kw)) {
                score += kw.includes(' ') ? 3 : 2;
            }
        }
        if (score > bestScore) {
            bestScore = score;
            bestTopic = topic;
        }
    }

    return bestScore >= 2 ? bestTopic : null;
}

export class EmyAiService {
    private generateLocalReply(params: {
        message: string;
        history: EmyChatTurn[];
        isAuthenticated: boolean;
        hasUploadedDocs: boolean;
        retrievedChunks: RetrievedChunk[];
    }): { reply: string; usedDocs: boolean } {
        const { message, history, isAuthenticated, hasUploadedDocs, retrievedChunks } = params;

        // 1. Greetings & small talk (but allow affirmative follow-ups like "yes" if continuing doc context)
        const lastAssistantTurn = [...history].reverse().find((t) => t.role === 'assistant');
        const wasDiscussingDocs =
            Boolean(lastAssistantTurn) &&
            /Based on|overview from|uploaded documents|Company Knowledge Documents/i.test(
                lastAssistantTurn!.content,
            );

        if (isAffirmativeFollowUp(message) && hasUploadedDocs && wasDiscussingDocs && retrievedChunks.length > 0) {
            return {
                reply: buildDocumentAnswer('summary', retrievedChunks, true),
                usedDocs: true,
            };
        }

        const greetingReply = isGreetingOrSmallTalk(message);
        if (greetingReply) {
            return { reply: greetingReply, usedDocs: false };
        }

        // 2. Uploaded company document matches (prioritized when relevant chunks exist)
        if (
            retrievedChunks.length > 0 &&
            (retrievedChunks[0].score >= 0.10 || isBroadSummaryRequest(message))
        ) {
            return {
                reply: buildDocumentAnswer(message, retrievedChunks, isBroadSummaryRequest(message)),
                usedDocs: true,
            };
        }

        // 3. Platform knowledge topics
        const directTopic = matchPlatformTopic(message);
        if (directTopic) {
            return { reply: directTopic.response, usedDocs: false };
        }

        // 4. Short follow-up using recent user history context
        const tokens = extractKeywords(message);
        if (tokens.length <= 2 && history.length > 0) {
            const lastUserTurn = [...history].reverse().find((t) => t.role === 'user');
            if (lastUserTurn) {
                const contextTopic = matchPlatformTopic(`${lastUserTurn.content} ${message}`);
                if (contextTopic) {
                    return { reply: contextTopic.response, usedDocs: false };
                }
            }
        }

        // 5. Missing company document guidance
        if (looksLikeCompanyDocQuestion(message)) {
            if (!isAuthenticated) {
                return {
                    reply: 'Please **log in** to your EmyChat account and upload your company documents under **Settings → Company Knowledge Documents** so I can answer company-specific questions privately.',
                    usedDocs: false,
                };
            }
            if (!hasUploadedDocs) {
                return {
                    reply: 'You have not uploaded any company documents yet. Go to **Settings → Company Knowledge Documents** and upload a PDF, DOCX, TXT, MD, or CSV file so I can answer questions from it.',
                    usedDocs: false,
                };
            }
            return {
                reply: 'I could not find that information in your currently uploaded documents. Please check or upload the relevant file under **Settings → Company Knowledge Documents**.',
                usedDocs: false,
            };
        }

        // 6. Strict off-topic refusal
        return { reply: OFF_TOPIC_REFUSAL, usedDocs: false };
    }

    async chat(params: {
        userId?: string;
        message: string;
        guestHistory?: EmyChatTurn[];
    }): Promise<EmyChatResponse> {
        const trimmedMessage = params.message.trim();
        if (!trimmedMessage) {
            throw new Error('Message cannot be empty.');
        }

        const isAuthenticated = Boolean(params.userId);
        let hasUploadedDocs = false;
        let retrievedChunks: RetrievedChunk[] = [];
        let history: EmyChatTurn[] = [];

        if (params.userId) {
            hasUploadedDocs = await emeyDocumentService.hasDocuments(params.userId);
            if (hasUploadedDocs) {
                if (isBroadSummaryRequest(trimmedMessage) || isAffirmativeFollowUp(trimmedMessage)) {
                    retrievedChunks = await emeyDocumentService.getDocumentOverviewChunks(
                        params.userId,
                        8,
                    );
                } else {
                    retrievedChunks = await emeyDocumentService.searchUserChunks(
                        params.userId,
                        trimmedMessage,
                        5,
                    );
                }
            }

            const previousMessages = await prisma.emyChatMessage.findMany({
                where: { userId: params.userId },
                orderBy: { createdAt: 'desc' },
                take: MAX_HISTORY_MESSAGES,
                select: { role: true, content: true },
            });

            history = previousMessages.reverse().map((m) => ({
                role: m.role === 'assistant' ? 'assistant' : 'user',
                content: m.content,
            }));
        } else if (Array.isArray(params.guestHistory)) {
            history = params.guestHistory
                .slice(-MAX_HISTORY_MESSAGES)
                .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0);
        }

        const { reply, usedDocs } = this.generateLocalReply({
            message: trimmedMessage,
            history,
            isAuthenticated,
            hasUploadedDocs,
            retrievedChunks,
        });

        const sources = usedDocs
            ? Array.from(new Set(retrievedChunks.map((c) => c.fileName)))
            : [];

        if (params.userId) {
            const [savedUserMsg, savedAssistantMsg] = await prisma.$transaction([
                prisma.emyChatMessage.create({
                    data: {
                        userId: params.userId,
                        role: 'user',
                        content: trimmedMessage,
                    },
                }),
                prisma.emyChatMessage.create({
                    data: {
                        userId: params.userId,
                        role: 'assistant',
                        content: reply,
                        sources: sources.length > 0 ? sources : undefined,
                    },
                }),
            ]);

            return {
                reply,
                sources,
                userMessageId: savedUserMsg.id,
                assistantMessageId: savedAssistantMsg.id,
                createdAt: savedAssistantMsg.createdAt.toISOString(),
            };
        }

        return {
            reply,
            sources: [],
            createdAt: new Date().toISOString(),
        };
    }

    async getHistory(userId: string) {
        return prisma.emyChatMessage.findMany({
            where: { userId },
            orderBy: { createdAt: 'asc' },
            take: 100,
            select: {
                id: true,
                role: true,
                content: true,
                sources: true,
                createdAt: true,
            },
        });
    }

    async clearHistory(userId: string) {
        await prisma.emyChatMessage.deleteMany({
            where: { userId },
        });
    }
}

export const emyAiService = new EmyAiService();
