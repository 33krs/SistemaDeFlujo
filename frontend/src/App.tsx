import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AppLayout } from "./components/layout/AppLayout";
import { Dashboard } from "./pages/Dashboard";
import { RulesBuilder } from "./pages/RulesBuilder";
import { MyRequests } from "./pages/MyRequests";
import { PendingApprovals } from "./pages/PendingApprovals";
import { Users } from "./pages/Users";
import { Login } from "./pages/Login";
import { RequireAuth } from "./components/RequireAuth";
import { AuthProvider } from "./context/AuthContext";

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth />}>
            <Route path="/" element={<AppLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="requests" element={<MyRequests />} />
              <Route path="approvals" element={<PendingApprovals />} />
              <Route path="rules" element={<RulesBuilder />} />
              <Route path="users" element={<Users />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
