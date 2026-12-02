"use strict";

module.exports = {
  module: {
    rules: [
      {
        exclude: /node_modules/u,
        test: /\.[cm]?tsx?$/u,
        use: {
          loader: "ts-loader",
          options: { compilerOptions: { noEmit: false } },
        },
      },
    ],
  },
  resolve: {
    extensionAlias: {
      ".cjs": [".cjs", ".cts"],
      ".js": [".js", ".ts"],
      ".mjs": [".mjs", ".mts"],
    },
    extensions: [".ts", ".tsx", ".mts", ".cts"],
  },
};
