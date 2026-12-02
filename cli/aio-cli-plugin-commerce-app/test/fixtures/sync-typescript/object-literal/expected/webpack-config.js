// My webpack settings
module.exports = {
  module: {
    rules: [
      { test: /\.css$/u, use: "css-loader" },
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
  resolve: { extensions: [".js"] },
};
