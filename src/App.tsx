import { AuthProvider } from "./context/AuthContext";
import AppRouter from "./Router";
import AppDialogs from "./components/common/AppDialogs";
import SelectSearch from "./components/common/SelectSearch";
import Tooltips from "./components/common/Tooltips";
import TextAreaMic from "./voice/TextAreaMic";

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
      {/* Every dropdown gets a search box when opened */}
      <SelectSearch />
      <AppDialogs />
      <Tooltips />
      {/* A microphone on whichever text area is being typed in */}
      <TextAreaMic />
    </AuthProvider>
  );
}
