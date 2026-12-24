/* ChatSave — per-platform DOM selectors.
 *
 * Everything that depends on a chat site's markup lives here. When a site ships
 * a redesign, this is the only file that should need changing. One entry per
 * platform; `current()` picks it by hostname. Each entry is a
 * list of candidates tried in order; prefer stable attributes (data-testid,
 * aria-label, role) over hashed class names.
 */
(function (g) {
  const CX = (g.CX = g.CX || {});

  /* Keys every platform entry may carry (lists of CSS selectors, tried in order):
     userMessage, assistantMessage (required), actionCopyButton, contentRoot,
     skip, artifactCard, codeLangLabel, title.
     attachmentImage + turn: images beside a message's text, and the row to look for them in.
     inlineSkip: chips inside a sentence that aren't part of it (citations).
     messageKey: attribute (on the message or a parent) with a unique id per message, on sites that keep only the
     messages near the screen in the page; the whole chat is then read while scrolling. */
  const COMMON_SKIP = ['button', '[role="button"]', '[aria-expanded]', 'details', 'summary', 'nav', '[class*="thinking" i]', '[class*="reasoning" i]', '[data-testid*="thinking" i]'];

  CX.selectors = {
    claude: {
      name: 'Claude', hosts: ['claude.ai'],
      /* One conversation turn (user or assistant). */
      turn: [
        '[data-test-render-count]',
        'div[data-testid^="conversation-turn"]',
        'div.group.relative'
      ],
      /* The user's prompt text inside a turn. */
      userMessage: [
        '[data-testid="user-message"]',
        'div.font-user-message'
      ],
      /* The assistant's rendered Markdown inside a turn. */
      assistantMessage: [
        'div.font-claude-message',
        'div.font-claude-response',
        '[data-is-streaming]',
        'div[class*="font-claude"]'
      ],
      /* The row of small icon buttons under an assistant reply (Copy, Retry…).
         We insert our Export button as a sibling of the Copy button. */
      actionCopyButton: [
        '[data-cds="MessageActions"] button[aria-label*="Copy" i]',
        'button[aria-label="Copy"]',
        'button[data-testid="action-bar-copy"]',
        'button[aria-label*="Copy" i]'
      ],
      /* Where the actual Markdown-rendered reply lives inside an assistant turn.
         Tool-use chips, thinking summaries, artifact cards and file cards sit
         OUTSIDE these roots, so parsing only roots skips them. */
      contentRoot: [
        '.standard-markdown',
        '[class*="standard-markdown"]',
        '.font-claude-message > div',
        '.font-claude-response > div'
      ],
      /* Containers whose text must never be exported: collapsible tool/thinking
         summaries, buttons, file and artifact cards. Applied inside roots too. */
      skip: [
        'button',
        '[role="button"]',
        '[aria-expanded]',
        'details',
        'summary',
        '[data-testid*="thinking" i]',
        '[data-testid*="tool" i]',
        '[data-testid*="file" i]',
        '[data-testid*="attachment" i]',
        'div[class*="thinking" i]'
      ],
      thinking: ['[data-testid*="thinking" i]', 'details', 'div[class*="thinking" i]'],
      /* Images attached to a message, outside its text: screenshots you paste, images Claude sends.
         Searched in the message's row (article). Tool-step screenshots and file cards don't match. */
      attachmentImage: ['[data-cds="MessageAttachmentsImage"] img', 'button[data-testid="file-thumbnail"] img'],
      /* Artifact cards embedded in a reply. */
      artifactCard: [
        '[data-testid*="artifact" i]',
        'button[aria-label*="artifact" i]',
        'div[class*="artifact" i]'
      ],
      /* Code block wrapper: <pre> whose header may hold the language label. */
      codeLangLabel: [
        'div.text-text-500',
        'div[class*="language"]',
        'span[class*="language"]'
      ],
      /* The composer area; the "Export chat" button is anchored near it. */
      composer: [
        'fieldset',
        'div[data-testid="composer"]',
        'div[contenteditable="true"]'
      ],
      /* Chat title: tab title minus " - Claude", or a header element. */
      title: [
        'button[data-testid="chat-title-button"]',
        'header h1',
        'h1'
      ]
    },

    /* Selectors below are current as of Sep 2026 for the action row and message
       containers; user/assistant split on some Chinese sites is inferred from
       naming and unverified. */
    chatgpt: {
      name: 'ChatGPT', hosts: ['chatgpt.com', 'chat.openai.com'],
      /* One [data-turn-key] holds the prompt and its reply; the units inside it are the messages (Dec 2026). */
      userMessage: ['[data-content-search-unit-key$=":user"]', '[data-message-author-role="user"]', 'article[data-turn="user"]'],
      assistantMessage: ['[data-content-search-unit-key$=":assistant"]', '[data-message-author-role="assistant"]', 'article[data-turn="assistant"]'],
      actionCopyButton: ['.turn-action-controls button[data-testid*="copy"]', '[data-testid*="copy-turn-action-button"]', '.turn-action-controls button[aria-label*="Copy" i]'],
      messageKey: 'data-content-search-unit-key',
      turn: ['[data-chatgpt-search-unit-key$=":user"]'], attachmentImage: ['button img'],
      contentRoot: ['[data-response-body]', '.markdown', '[class*="markdown"]'],
      skip: [...COMMON_SKIP, '.turn-action-controls', '.sr-only', '[data-markdown-copy="exclude"]'], artifactCard: [], codeLangLabel: [], title: ['h1']
    },
    gemini: {
      name: 'Gemini', hosts: ['gemini.google.com'],
      userMessage: ['user-query .query-content', 'user-query'],
      assistantMessage: ['model-response'],
      actionCopyButton: ['message-actions button[data-test-id="copy-button"]', 'message-actions copy-button button', 'message-actions button[aria-label*="Copy" i]'],
      contentRoot: ['message-content .markdown', '.markdown'],
      skip: [...COMMON_SKIP, 'message-actions', 'sources-list', 'user-query :is(h1,h2,h3,h4,h5,h6)'] /* hidden "You said …" heading */, artifactCard: [], codeLangLabel: ['.code-block-decoration span', '.code-block-decoration'], title: [], // its only h1 is a fixed "Conversation with Gemini"
      turn: ['user-query'], attachmentImage: ['img[data-test-id="uploaded-img"]']
    },
    aistudio: {
      name: 'Google AI Studio', hosts: ['aistudio.google.com'],
      userMessage: ['ms-chat-turn:has([data-turn-role="User"])', '[data-turn-role="User"]'],
      assistantMessage: ['ms-chat-turn:has([data-turn-role="Model"])', '[data-turn-role="Model"]'],
      actionCopyButton: ['ms-chat-turn:has([data-turn-role="Model"]) .copy-turn-button', 'ms-chat-turn button[aria-label*="Copy" i]', 'ms-chat-turn button[mattooltip*="Copy" i]'],
      contentRoot: ['ms-prompt-chunk', 'ms-cmark-node'],
      messageKey: 'id', // turns off screen are emptied
      skip: [...COMMON_SKIP, '.turn-action-strip', '.turn-information', 'ms-thought-chunk'], inlineSkip: ['.turn-action-strip'], artifactCard: [], codeLangLabel: [], title: ['h1']
    },
    notebooklm: {
      name: 'Gemini Notebook', hosts: ['notebooklm.google.com', 'notebook.google.com'],
      userMessage: ['chat-message:has(.from-user-container)', 'chat-message[class*="user"]'],
      assistantMessage: ['chat-message:has(.to-user-container)', 'chat-message:not([class*="user"])'],
      actionCopyButton: ['chat-panel mat-card-actions chat-actions button[aria-label*="Copy" i]', 'chat-actions button'],
      contentRoot: ['.message-text-content', '.to-user-container'],
      skip: [...COMMON_SKIP, 'chat-actions', 'mat-card-actions'], artifactCard: [], codeLangLabel: [], title: ['h1', '.notebook-title']
    },
    grok: {
      name: 'Grok', hosts: ['grok.com', 'x.com'],
      userMessage: ['[data-testid="user-message"]', '.message-bubble'],
      assistantMessage: ['[data-testid="assistant-message"]'],
      actionCopyButton: ['[data-testid="response-footer-actions"] button[aria-label*="Copy" i]', '[data-testid="response-footer-actions"] button', '[id^="response"] .action-buttons button[aria-label*="Copy" i]', '[id^="response"] .action-buttons button'],
      contentRoot: ['[data-response-markdown]', '.response-content-markdown', '.prose', '.markdown'],
      messageKey: 'data-plane-row',
      turn: ['[data-user-message-row]'], attachmentImage: ['[data-testid="user-turn-attachments"] button img'],
      skip: [...COMMON_SKIP, '.action-buttons', '[data-no-copy]', '[data-pdf-exclude]', '[data-testid="conversation-trace-slot"]'], artifactCard: ['[data-attachment]'], codeLangLabel: ['[class*="language"]'], title: ['h1']
    },
    deepseek: {
      name: 'DeepSeek', hosts: ['chat.deepseek.com'],
      userMessage: ['.ds-message:not(:has(> .ds-markdown))'],
      assistantMessage: ['.ds-message:has(> .ds-markdown)'],
      /* The action row's buttons have no labels; Copy is the first. */
      actionCopyButton: ['.ds-message:has(> .ds-markdown) + .ds-flex :nth-child(1 of [role="button"])', '.ds-message ~ div .ds-icon-button:first-child', '.ds-icon-button[aria-label*="Copy" i]', 'div[role="button"][aria-label*="Copy" i]'],
      messageKey: 'data-virtual-list-item-key',
      contentRoot: ['.ds-assistant-message-main-content', '.ds-markdown'],
      skip: [...COMMON_SKIP, '.ds-think-content'], artifactCard: [], codeLangLabel: ['.md-code-block-banner span', '[class*="code-block-banner"]'], title: ['h1']
    },
    perplexity: {
      name: 'Perplexity', hosts: ['perplexity.ai', 'www.perplexity.ai'],
      userMessage: ['[data-message-bubble="right"]', 'h1[class*="query" i]', '[class*="query" i] h1', 'div[class*="font-display"]'],
      assistantMessage: ['[data-renderer="lm"]:not([data-message-bubble] *)', '.prose'],
      turn: [':has(> div > [data-message-bubble="right"])'], attachmentImage: ['button[data-asset-chip][data-media-kind="image"] img'],
      inlineSkip: ['.citation', '.citation-nbsp'],
      actionCopyButton: ['button[aria-label="Copy"]', 'button[aria-label*="Copy" i]'],
      contentRoot: ['.prose'],
      skip: COMMON_SKIP, artifactCard: [], codeLangLabel: ['[class*="language"]'], title: ['h1']
    },
    /* copilot.com and Microsoft 365 Copilot share one interface; the ai-message selectors are the older copilot.microsoft.com. */
    copilot: {
      name: 'Copilot', hosts: ['copilot.com', 'copilot.microsoft.com', 'm365.cloud.microsoft'],
      userMessage: ['[data-testid="chatQuestion"] [data-testid="chatOutput"]', '[id*="chatMessageRequest-"]', '[data-testid="user-message"]', '[data-content="user-message"]'],
      assistantMessage: ['[id*="chatMessageResponse-"]', '[data-testid="ai-message"]', '[data-content="ai-message"]'],
      actionCopyButton: ['[id*="chatMessageResponse-"] button[data-testid="CopyButtonTestId"]', 'button[aria-label="Copy"]', 'button[title="Copy"]'],
      messageKey: 'data-message-index',
      turn: ['[data-testid="chatQuestion"]'], attachmentImage: ['[role="button"] img'],
      contentRoot: ['[data-testid="markdown-reply"]'],
      skip: [...COMMON_SKIP, '[data-message-type="Progress"]', '[class*="ChainOfThought"]'], artifactCard: [], codeLangLabel: ['[class*="language"]'], title: ['h1']
    },
    githubcopilot: {
      name: 'GitHub Copilot', hosts: ['github.com'],
      /* Class names end in a build hash (bubble__RR-pLx), so match the part before it. */
      userMessage: ['[data-turn-id] [class*="bubble__"] .markdown-body', '[class*="UserMessage-module__"]', '[class*="ChatMessage-module__container"]:not(:has([class*="MarkdownRenderer-module__container"]))'],
      assistantMessage: ['[data-turn-id] [class*="responseContainer__"]', '[class*="ChatMessage-module__container"]:has([class*="MarkdownRenderer-module__container"])', '[class*="ChatMessage-module__content"]'],
      actionCopyButton: ['[class*="responseContainer__"] > [role="toolbar"] button:has(+ [aria-label^="Copy" i])', '[class*="ChatMessage-module__actions"][data-testid="nonshared-toolbar"] button[aria-label*="Copy" i]', '[class*="ChatMessage-module__actions"][data-testid="nonshared-toolbar"] button'],
      messageKey: 'data-turn-id',
      turn: ['[class*="bubble__"]'], attachmentImage: ['[class*="images__"] img'],
      contentRoot: ['[class*="assistantText__"] .markdown-body', '[class*="MarkdownRenderer-module__container"]'],
      skip: [...COMMON_SKIP, '[data-testid="nonshared-toolbar"]'], artifactCard: [], codeLangLabel: [], title: ['h1']
    },
    kimi: {
      name: 'Kimi', hosts: ['kimi.com', 'www.kimi.com', 'kimi.ai', 'www.kimi.ai', 'kimi.moonshot.cn'],
      userMessage: ['.segment-user', '[class*="segment-user"]'],
      assistantMessage: ['.segment-assistant', '[class*="segment-assistant"]:not([class*="actions"])'],
      actionCopyButton: ['.segment-assistant-actions-content button[aria-label*="Copy" i]', '.segment-assistant-actions-content button', '.segment-assistant-actions-content [class*="copy" i]'],
      contentRoot: ['.markdown-container'],
      skip: [...COMMON_SKIP, '.thinking-container', '.segment-assistant-actions-content', '.segment-user-action-row', '.segment-code-header'], inlineSkip: ['.segment-user-action-row', '.segment-code-header'],
      artifactCard: ['.preview-card'], codeLangLabel: ['.segment-code-lang', '[class*="language"]'], title: ['h1']
    },
    qwen: {
      name: 'Qwen', hosts: ['chat.qwen.ai', 'chat.qwenlm.ai', 'www.qianwen.com', 'tongyi.aliyun.com'],
      userMessage: ['.qwen-chat-message-user .chat-user-message', '.user-message', '[class*="user-message"]', '[class*="questionItem"]'],
      assistantMessage: ['.qwen-chat-message-assistant', '.response-message', '[class*="response-message"]:not([class*="footer"])', '[class*="answerItem"]'],
      actionCopyButton: ['.response-message-footer .qwen-chat-package-comp-new-action-control-icons button', '.response-message-footer button[aria-label*="Copy" i]', '.response-message-footer [class*="copy" i]'],
      turn: ['.qwen-chat-message-user'], attachmentImage: ['.chat-user-message-files img'],
      contentRoot: ['.response-message-content.phase-answer', '.markdown', '[class*="markdown"]'],
      skip: [...COMMON_SKIP, '.response-message-footer'], artifactCard: [], codeLangLabel: ['.qwen-markdown-code-header > div', '[class*="language"]'], title: ['h1', '.chat-item-drag-active'] // the tab only says "Qwen"
    },

    /* The platform entry for the page we are on. */
    current() {
      const h = location.hostname;
      for (const k in CX.selectors) {
        const e = CX.selectors[k];
        if (e && e.hosts && e.hosts.some((x) => h === x || h.endsWith('.' + x))) return { key: k, ...e };
      }
      return null;
    },

    /* First matching element (within root) across a candidate list. */
    q(list, root = document) {
      for (const s of list) { try { const el = root.querySelector(s); if (el) return el; } catch (_) {} }
      return null;
    },
    /* All matches for the first candidate that yields any. */
    qa(list, root = document) {
      for (const s of list) { try { const els = root.querySelectorAll(s); if (els.length) return Array.from(els); } catch (_) {} }
      return [];
    },
    matches(el, list) {
      return list.some((s) => { try { return el.matches(s); } catch (_) { return false; } });
    }
  };
})(globalThis);
