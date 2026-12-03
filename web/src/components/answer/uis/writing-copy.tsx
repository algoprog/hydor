// A copy button with its words on it, for the writing views of texts to copy.
import { useState } from 'react';
import { Btn } from '../kit';
import { CopyMark } from '../../CopyMark';
import { copyText } from './writing-text';

export function CopyWords({ text, label, primary, className }: { text: string | (() => string); label: string; primary?: boolean; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Btn
      primary={primary}
      className={className}
      icon={<CopyMark done={ok} />}
      onClick={() => {
        void copyText(typeof text === 'function' ? text() : text);
        setOk(true);
        setTimeout(() => setOk(false), 1200);
      }}
    >
      {label}
    </Btn>
  );
}
