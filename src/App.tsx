import { AuthProvider } from "./context/AuthContext";
import AppRouter from "./Router";
import AppDialogs from "./components/common/AppDialogs";
import SelectSearch from "./components/common/SelectSearch";

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
      {/* Every dropdown gets a search box when opened */}
      <SelectSearch />
      <AppDialogs />
    </AuthProvider>
  );
}
