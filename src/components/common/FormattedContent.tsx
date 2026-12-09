import React from 'react';
import { Employee } from '../../types';

interface FormattedContentProps {
  text: string;
  employees: Employee[];
  onHashtagClick?: (tag: string) => void;
  onMentionClick?: (employee: Employee) => void;
}

export const FormattedContent: React.FC<FormattedContentProps> = ({
  text,
  employees,
  onHashtagClick,
  onMentionClick,
}) => {
  // Split preserving whitespace & newlines while capturing @handles and #hashtags
  const tokens = text.split(/(@[a-zA-Z0-9_.]+|#[a-zA-Z0-9_\u00C0-\u1EF9]+)/g);

  return (
    <div className="whitespace-pre-line text-[14.5px] leading-relaxed text-slate-700">
      {tokens.map((token, idx) => {
        if (token.startsWith('@') && token.length > 1) {
          const handle = token.slice(1);
          const emp = employees.find((e) => e.handle.toLowerCase() === handle.toLowerCase());
          return (
            <button
              key={idx}
              type="button"
              onClick={() => emp && onMentionClick?.(emp)}
              className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold text-[13px] hover:bg-blue-100 transition-colors"
              title={emp ? `${emp.name} (${emp.role})` : token}
            >
              @{emp ? emp.name : handle}
            </button>
          );
        }
        if (token.startsWith('#') && token.length > 1) {
          const tag = token.slice(1);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onHashtagClick?.(tag)}
              className="inline-block text-emerald-700 font-semibold hover:underline mx-0.5"
            >
              {token}
            </button>
          );
        }
        return <React.Fragment key={idx}>{token}</React.Fragment>;
      })}
    </div>
  );
};
