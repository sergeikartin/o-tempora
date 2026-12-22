export type BoldRun = { text: string; isBold: boolean };

// Splits `**bold**` markup into runs so Profile views render it as elements,
// never as injected HTML. An unpaired `**` stays literal.
export function parseBoldRuns(text: string): BoldRun[] {
  const parts = text.split('**');
  if (parts.length % 2 === 0) return [{ text, isBold: false }];
  return parts
    .map((part, index) => ({ text: part, isBold: index % 2 === 1 }))
    .filter((run) => run.text !== '');
}

export function RichText({ text }: { text: string }) {
  return parseBoldRuns(text).map((run, index) =>
    run.isBold ? (
      // The runs are positional and never reorder.
      // biome-ignore lint/suspicious/noArrayIndexKey: static split of a string
      <strong key={index}>{run.text}</strong>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: static split of a string
      <span key={index}>{run.text}</span>
    ),
  );
}
