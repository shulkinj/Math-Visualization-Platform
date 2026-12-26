import { useLocation } from "react-router";
import "./classroom.css";
import { StudentApp } from "./student/StudentApp";
import { TeachApp } from "./teach/TeachApp";

/** `#/class` for students and `#/teach` for teachers. */
export default function ClassroomApp() {
  return useLocation().pathname.startsWith("/teach") ? <TeachApp /> : <StudentApp />;
}
