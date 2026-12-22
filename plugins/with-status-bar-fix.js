const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

// On iOS 27 scene-lifecycle builds, react-native-screens installs its navigation
// controller as the root VC's childForStatusBarStyle, so UIKit reads the bar style
// from the screens child (per-screen default) and ignores the global style that
// React Native's StatusBar stores in RCTStatusBarAppearance. Returning nil here
// makes UIKit consult ExpoRootViewController.preferredStatusBarStyle, which already
// returns RCTStatusBarAppearance.style, restoring JS-controlled bar styling.
const FIX = `
  override func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    super.scene(scene, willConnectTo: session, options: connectionOptions)
    let sel = #selector(getter: UIViewController.childForStatusBarStyle)
    if let imp = class_getMethodImplementation(SceneDelegate.self, #selector(SceneDelegate.sbNoStatusBarChild)) {
      class_addMethod(ExpoRootViewController.self, sel, imp, "@@:")
    }
  }

  @objc private func sbNoStatusBarChild() -> UIViewController? {
    return nil
  }
`;

module.exports = function withStatusBarFix(config) {
  return withDangerousMod(config, [
    "ios",
    (cfg) => {
      const file = path.join(
        cfg.modRequest.platformProjectRoot,
        "Keyring",
        "SceneDelegate.swift",
      );
      let src = fs.readFileSync(file, "utf8");
      src = src.replace(
        "internal import Expo",
        "internal import Expo\ninternal import ExpoModulesCore",
      );
      src = src.replace(
        "class SceneDelegate: ExpoAppSceneDelegate {\n  // Extension point for config plugins.\n}",
        "class SceneDelegate: ExpoAppSceneDelegate {\n  // Extension point for config plugins.\n" + FIX + "}",
      );
      fs.writeFileSync(file, src);
      return cfg;
    },
  ]);
};