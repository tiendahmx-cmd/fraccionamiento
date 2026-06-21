import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, Redirect } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import FileManager from "./pages/FileManager";
import Announcements from "./pages/Announcements";
import AdminUsers from "./pages/AdminUsers";
import AdminPermissions from "./pages/AdminPermissions";
import { useAuth } from "./_core/hooks/useAuth";
import MyFees from "./pages/MyFees";
import AdminFees from "./pages/AdminFees";

function Router() {
  const { user, loading } = useAuth();

  return (
    <Switch>
      {/* Public route */}
      <Route path="/login" component={Login} />

      {/* Redirect root to dashboard or login */}
      <Route path="/">
        {loading ? null : user ? <Redirect to="/dashboard" /> : <Redirect to="/login" />}
      </Route>

      {/* Protected routes */}
      <Route path="/dashboard" component={Dashboard} />
      <Route path="/files" component={FileManager} />
      <Route path="/announcements" component={Announcements} />
      <Route path="/fees" component={MyFees} />
      <Route path="/admin/users" component={AdminUsers} />
      <Route path="/admin/permissions" component={AdminPermissions} />
      <Route path="/admin/fees" component={AdminFees} />

      {/* 404 */}
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster richColors position="top-right" />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
