import nextCoreWebVitals from "eslint-config-next/core-web-vitals";

const eslintConfig = [
  ...nextCoreWebVitals,
  {
    rules: {
      // eslint-plugin-react-hooks v7 (bundled in eslint-config-next@16) introduces React
      // Compiler lint rules not present in Next 15; keep standard hooks/a11y rules active.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
      "react-hooks/immutability": "off",
      "react-hooks/incompatible-library": "off",
      "react-hooks/static-components": "off",
      "react-hooks/globals": "off",
    },
  },
];

export default eslintConfig;
