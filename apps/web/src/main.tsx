import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Layout } from "./components/Layout";
import { LoginPage } from "./pages/LoginPage";
import { EditRacePage } from "./pages/EditRacePage";
import { NewRacePage } from "./pages/NewRacePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RaceDetailPage } from "./pages/RaceDetailPage";
import { RacesPage } from "./pages/RacesPage";
import { RegisterPage } from "./pages/RegisterPage";
import { SeasonPage } from "./pages/SeasonPage";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { path: "/", element: <RacesPage /> },
      { path: "/races/new", element: <NewRacePage /> },
      { path: "/races/:slug/edit", element: <EditRacePage /> },
      { path: "/races/:slug", element: <RaceDetailPage /> },
      { path: "/login", element: <LoginPage /> },
      { path: "/register", element: <RegisterPage /> },
      { path: "/season", element: <SeasonPage /> },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
