import { createRoot } from "react-dom/client";
import { createTheme, CssBaseline, ThemeProvider } from "@mui/material";
import App from "./App";
import "./style.css";

const theme = createTheme({
  palette: {
    mode: "light",
    primary: { main: "#137c82", dark: "#105d66", light: "#55a9a7" },
    secondary: { main: "#e88a52", dark: "#bd6536", light: "#f4b27c" },
    background: { default: "#f4f6f7", paper: "#ffffff" },
    text: { primary: "#172d3d", secondary: "#5e6d79" },
    success: { main: "#367a62" },
  },
  typography: {
    fontFamily: '"Inter", "Segoe UI", Arial, sans-serif',
    h1: { fontFamily: '"Inter", "Segoe UI", Arial, sans-serif', fontWeight: 750 },
    h2: { fontFamily: '"Inter", "Segoe UI", Arial, sans-serif', fontWeight: 750 },
    h3: { fontFamily: '"Inter", "Segoe UI", Arial, sans-serif', fontWeight: 750 },
    h4: { fontFamily: '"Inter", "Segoe UI", Arial, sans-serif', fontWeight: 750 },
    h5: { fontFamily: '"Inter", "Segoe UI", Arial, sans-serif', fontWeight: 700 },
    h6: { fontFamily: '"Inter", "Segoe UI", Arial, sans-serif', fontWeight: 700 },
    button: { fontWeight: 700, textTransform: "none" },
  },
  shape: { borderRadius: 12 },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 999, paddingInline: 20, minHeight: 42 },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none" },
      },
    },
  },
});

createRoot(document.getElementById("root")!).render(
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <App />
  </ThemeProvider>,
);
