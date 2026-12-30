import { useEffect, useRef, useState, type RefObject } from "react";
import { Link } from "react-router";

/** The slim line under the top bar, inside a subject. It names the subject once the title is out of sight. */
export function SubjectLine({ home, name, title }: { home: string; name: string; title: RefObject<Element | null> }) {
  const line = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const covered = Math.round(line.current!.getBoundingClientRect().bottom);
    const seen = new IntersectionObserver(([entry]) => setGone(!entry.isIntersecting), {
      rootMargin: `-${covered}px 0px 0px`,
    });
    seen.observe(title.current!);
    return () => seen.disconnect();
  }, [title]);
  return (
    <div className="subject-line" ref={line}>
      <Link to={home}>← All subjects</Link>
      {gone && <span>{name}</span>}
    </div>
  );
}
