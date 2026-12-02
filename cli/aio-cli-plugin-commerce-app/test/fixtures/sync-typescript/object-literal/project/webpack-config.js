// My webpack settings
module.exports = {
  module: { rules: [{ test: /\.css$/u, use: "css-loader" }] },
  resolve: { extensions: [".js"] },
};
