export default function FloatingPages() {
  return (
    <div className="floating-pages" aria-hidden="true">
      {[0, 1, 2].map((page) => (
        <div
          className={`floating-sheet floating-sheet-${page}`}
          key={page}
        >
          <span className="sheet-heading" />
          <span className="sheet-line" />
          <span className="sheet-line" />
          <span className="sheet-line sheet-line-short" />
          <span className="sheet-line" />
          <span className="sheet-line sheet-line-short" />
        </div>
      ))}
    </div>
  );
}