import { createBrowserRouter, Navigate } from "react-router-dom";
import { App } from "./views/App";
import { LoginPage, RegisterPage } from "./views/AuthPages";
import { DashboardPage } from "./views/DashboardPage";
import { ExpensesPage, ExpenseFormPage, ExpenseDetailPage } from "./views/ExpensePages";
import { UsersPage } from "./views/UsersPage";
import { AuditPage } from "./views/AuditPage";

export const router = createBrowserRouter([
  { path: "/login", element: <LoginPage /> },
  { path: "/register", element: <RegisterPage /> },
  { path: "/", element: <App />, children: [
    { index: true, element: <DashboardPage /> },
    { path: "expenses", element: <ExpensesPage /> },
    { path: "expenses/new", element: <ExpenseFormPage /> },
    { path: "expenses/:id/edit", element: <ExpenseFormPage /> },
    { path: "expenses/:id", element: <ExpenseDetailPage /> },
    { path: "users", element: <UsersPage /> },
    { path: "audit", element: <AuditPage /> },
    { path: "*", element: <Navigate to="/" replace /> },
  ] },
]);
