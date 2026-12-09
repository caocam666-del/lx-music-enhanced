; LX Music 增强版 —— 安装/卸载向导外观定制
; 由 electron-builder 的 nsis.include 注入，在 MUI 页面插入之前生效。

; ---------- 主题配色（与播放器深色主题「流光夜阑」一致） ----------
!define MUI_BGCOLOR "0C1020"
!define MUI_TEXTCOLOR "EEF2FC"
!define MUI_HEADER_TEXTCOLOR "EEF2FC"

; 安装进度页日志区配色（深底浅字），与向导其余页面统一
!define MUI_INSTFILESPAGE_COLORS "0xEEF2FC 0x0C1020"

; 统一字体：微软雅黑同时覆盖中英文
!define MUI_TEXT_FONT "Microsoft YaHei UI"
!define MUI_TEXT_FONT_SIZE 9
!define MUI_HEADER_FONT "Microsoft YaHei UI"
!define MUI_HEADER_FONT_SIZE 14
!define MUI_WELCOMEPAGE_TITLE_3LINES

; ---------- 欢迎页（默认没有，新增） ----------
!macro customWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "欢迎安装 LX 音乐增强版"
  !define MUI_WELCOMEPAGE_TEXT "沉浸式听歌体验$\r$\n$\r$\n本向导将引导你完成 LX Music 增强版的安装。$\r$\n$\r$\n点击「下一步」继续。"
  !insertmacro MUI_PAGE_WELCOME
!macroend

; ---------- 完成页（品牌化，保留「安装后运行」） ----------
!macro customFinishPage
  !ifndef HIDE_RUN_AFTER_FINISH
    Function StartApp
      ${if} ${isUpdated}
        StrCpy $1 "--updated"
      ${else}
        StrCpy $1 ""
      ${endif}
      ${StdUtils.ExecShellAsUser} $0 "$launchLink" "open" "$1"
    FunctionEnd

    !define MUI_FINISHPAGE_RUN
    !define MUI_FINISHPAGE_RUN_FUNCTION "StartApp"
    !define MUI_FINISHPAGE_RUN_TEXT "立即启动 LX Music 增强版"
  !endif
  !define MUI_FINISHPAGE_TITLE "安装完成"
  !define MUI_FINISHPAGE_TEXT "LX Music 增强版已成功安装。$\r$\n$\r$\n如果喜欢，欢迎在 GitHub 上给项目点个 Star。"
  !define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishPageShow
  !insertmacro MUI_PAGE_FINISH
  ; 注意：$mui.FinishPage.Run 由 MUI_PAGE_FINISH 声明，Function 必须放在它之后，
  ; 否则 makensis 会报 "unknown variable"（本项目把 warning 当 error）。
  Function FinishPageShow
    StrCmp $mui.FinishPage.Run "0" finish_show_done
    ; 复选框在启用视觉样式时会忽略 SetCtlColors（文字保持系统黑、背景画成白条）。
    ; 关掉它的视觉样式后，才能与深色向导真正同层。
    System::Call 'uxtheme::SetWindowTheme(i $mui.FinishPage.Run, w "", w "")'
    SetCtlColors $mui.FinishPage.Run "${MUI_TEXTCOLOR}" "${MUI_BGCOLOR}"
    finish_show_done:
  FunctionEnd
!macroend

; ---------- 卸载欢迎页（品牌化） ----------
!macro customUnWelcomePage
  !define MUI_WELCOMEPAGE_TITLE "卸载 LX 音乐增强版"
  !define MUI_WELCOMEPAGE_TEXT "本向导将把 LX Music 增强版从你的电脑中移除。$\r$\n$\r$\n你的歌单与设置会保留在用户数据目录中。"
  !insertmacro MUI_UNPAGE_WELCOME
!macroend
