import { Link, useLocation } from "react-router";
import "./classroom.css";
import { TeachPage } from "./TeachPage";

/** `#/class` for students and `#/teach` for teachers. */
export default function ClassroomApp() {
  const { pathname } = useLocation();
  if (pathname === "/teach") return <TeachPage />;
  return (
    <div className="center-message">
      <h1>{pathname === "/class" ? "Class sign-in isn't ready yet" : "That page doesn't exist"}</h1>
      <p>You don't need to sign in to use the activities.</p>
      <Link to="/">See all activities</Link>
    </div>
  );
}
