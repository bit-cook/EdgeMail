import { Navigate } from "react-router";

/** Protected entry point used by the public homepage's login button. */
export default function MailEntry() {
	return <Navigate to="/" replace />;
}
