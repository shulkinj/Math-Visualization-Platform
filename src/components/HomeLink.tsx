import { Link } from "react-router";
import "./home-link.css";

/**
 * The way home, in the top left corner: Hippocrates' moon, whose crescent has exactly the area of its triangle.
 * The files are in docs/brand.
 */
export function HomeLink() {
  return (
    <Link to="/" className="home-link" aria-label="Home" title="Home">
      <svg viewBox="0 -13.255 77.255 77.255" aria-hidden="true">
        <path fill="var(--butter)" d="M0 0A45.255 45.255 0 0 1 64 64L40 24Z" />
        <path fill="#3a3163" d="M0 0A64 64 0 0 1 64 64L24 40Z" />
        <path fill="var(--cyan)" d="M0 0V64H64Z" />
      </svg>
    </Link>
  );
}
