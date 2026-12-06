/** Huginn and Muninn ravens animation (loading/progress). */
export function Ravens({ text, id }: { text: string; id?: string }) {
  return (
    <div className="aud-ravens" role="status" aria-live="polite">
      <div className="aud-ravens__stage" aria-hidden="true">
        <svg className="aud-ravens__bird aud-ravens__bird--huginn"><use href="#aud-i-cuervo" /></svg>
        <svg className="aud-ravens__bird aud-ravens__bird--muninn"><use href="#aud-i-cuervo" /></svg>
        <div className="aud-ravens__ledger"><i></i><i></i><i></i></div>
      </div>
      <p className="aud-ravens__text" id={id}>{text}</p>
    </div>
  );
}
