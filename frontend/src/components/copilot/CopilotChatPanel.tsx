import React, { useEffect, useRef, useState } from 'react';
import { Send, RotateCcw } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { CopilotMessage } from '../../types';

interface CopilotChatPanelProps {
  messages: CopilotMessage[];
  isStreaming: boolean;
  error: string | null;
  onSend: (query: string) => void;
  onReset: () => void;
}

const SUGGESTED_QUERIES = [
  'Analyze environmental risk for selected parcels',
  'What zoning regulations apply here?',
  'Generate an optimized land-use plan',
  'Explain the main risk factors',
];

export function CopilotChatPanel({
  messages,
  isStreaming,
  error,
  onSend,
  onReset,
}: CopilotChatPanelProps) {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = () => {
    const q = input.trim();
    if (!q || isStreaming) return;
    setInput('');
    onSend(q);
  };

  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      height: '100%',
      background: 'rgba(255,255,255,0.02)',
      borderRadius: 12,
      border: '1px solid rgba(255,255,255,0.07)',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        padding: '14px 18px',
        borderBottom: '1px solid rgba(255,255,255,0.07)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: '#e0e0e0' }}>Planner's Copilot</div>
          <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>
            Ask anything about your parcels
          </div>
        </div>
        {messages.length > 0 && (
          <button
            onClick={onReset}
            title="New conversation"
            style={{
              background: 'none', border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 6, padding: '4px 8px', cursor: 'pointer',
              color: '#666', display: 'flex', alignItems: 'center', gap: 4,
            }}
          >
            <RotateCcw size={12} />
            <span style={{ fontSize: 11 }}>Reset</span>
          </button>
        )}
      </div>

      {/* Messages */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {messages.length === 0 && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 16 }}>
            <div style={{ textAlign: 'center', color: '#444', fontSize: 13 }}>
              Select parcels on the map, then ask a question
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {SUGGESTED_QUERIES.map(q => (
                <button
                  key={q}
                  onClick={() => onSend(q)}
                  style={{
                    background: 'rgba(79,255,167,0.06)',
                    border: '1px solid rgba(79,255,167,0.15)',
                    borderRadius: 8, padding: '10px 14px',
                    color: '#aaa', fontSize: 12, cursor: 'pointer',
                    textAlign: 'left', transition: 'all 0.2s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.borderColor = 'rgba(79,255,167,0.4)')}
                  onMouseLeave={e => (e.currentTarget.style.borderColor = 'rgba(79,255,167,0.15)')}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg, idx) => (
          <ChatBubble key={idx} message={msg} />
        ))}

        {error && (
          <div style={{
            padding: '10px 14px', borderRadius: 8,
            background: 'rgba(255,107,107,0.1)', border: '1px solid rgba(255,107,107,0.2)',
            color: '#ff6b6b', fontSize: 12,
          }}>
            {error}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(255,255,255,0.07)' }}>
        <div style={{
          display: 'flex', gap: 8, alignItems: 'flex-end',
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: 10, padding: '8px 12px',
        }}>
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder="Ask about your parcels…"
            disabled={isStreaming}
            rows={1}
            style={{
              flex: 1, background: 'none', border: 'none', outline: 'none',
              color: '#e0e0e0', fontSize: 13, resize: 'none', maxHeight: 120,
              fontFamily: 'inherit', lineHeight: 1.5,
            }}
          />
          <button
            onClick={handleSend}
            disabled={isStreaming || !input.trim()}
            style={{
              background: input.trim() && !isStreaming ? '#4FFFA7' : 'rgba(79,255,167,0.15)',
              border: 'none', borderRadius: 7, padding: '7px',
              cursor: input.trim() && !isStreaming ? 'pointer' : 'not-allowed',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'all 0.2s', flexShrink: 0,
            }}
          >
            <Send size={15} color={input.trim() && !isStreaming ? '#0A1630' : '#4FFFA7'} />
          </button>
        </div>
        <div style={{ fontSize: 10, color: '#333', marginTop: 6, textAlign: 'center' }}>
          Enter to send · Shift+Enter for new line
        </div>
      </div>
    </div>
  );
}

function ChatBubble({ message }: { message: CopilotMessage }) {
  const isUser = message.role === 'user';

  return (
    <div style={{ display: 'flex', justifyContent: isUser ? 'flex-end' : 'flex-start' }}>
      <div style={{
        maxWidth: '85%',
        padding: '10px 14px',
        borderRadius: isUser ? '12px 12px 4px 12px' : '12px 12px 12px 4px',
        background: isUser ? 'rgba(79,255,167,0.12)' : 'rgba(255,255,255,0.05)',
        border: `1px solid ${isUser ? 'rgba(79,255,167,0.2)' : 'rgba(255,255,255,0.08)'}`,
        fontSize: 13,
        lineHeight: 1.6,
        color: '#d0d0d0',
      }}>
        {!message.content && message.isStreaming ? (
          <span style={{ color: '#555', fontStyle: 'italic' }}>Thinking…</span>
        ) : (
          <>
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                p: ({ children }) => <p style={{ margin: '0 0 6px 0' }}>{children}</p>,
                strong: ({ children }) => <strong style={{ color: '#e0e0e0' }}>{children}</strong>,
                em: ({ children }) => <em style={{ color: '#aaa' }}>{children}</em>,
                ul: ({ children }) => <ul style={{ margin: '4px 0', paddingLeft: 18 }}>{children}</ul>,
                li: ({ children }) => <li style={{ marginBottom: 2 }}>{children}</li>,
                code: ({ children }) => (
                  <code style={{
                    background: 'rgba(255,255,255,0.08)', borderRadius: 3,
                    padding: '1px 5px', fontSize: 12, color: '#4FFFA7',
                  }}>{children}</code>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
            {message.isStreaming && (
              <span style={{
                display: 'inline-block', width: 7, height: 14,
                background: '#4FFFA7', marginLeft: 2,
                animation: 'blink 0.8s step-end infinite',
                verticalAlign: 'text-bottom',
              }} />
            )}
          </>
        )}
      </div>
      <style>{`
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
      `}</style>
    </div>
  );
}
