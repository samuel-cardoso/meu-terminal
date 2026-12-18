# Meu Terminal starts zsh with ZDOTDIR here, so it can add its features
# after your own files run. This file only runs your .zshenv.
_meu_dir=$ZDOTDIR
if [[ -f "$MEU_TERMINAL_USER_ZDOTDIR/.zshenv" ]]; then
  ZDOTDIR=$MEU_TERMINAL_USER_ZDOTDIR
  . "$MEU_TERMINAL_USER_ZDOTDIR/.zshenv"
  # Your .zshenv may point ZDOTDIR at the folder with your other files.
  MEU_TERMINAL_USER_ZDOTDIR=$ZDOTDIR
fi
if [[ -o interactive ]]; then
  ZDOTDIR=$_meu_dir
else
  # A command (like a dev server) gets nothing from us: from here on zsh
  # reads your own files, and programs it starts see your own ZDOTDIR.
  if [[ -n $MEU_TERMINAL_ZDOTDIR_UNSET ]]; then
    unset ZDOTDIR
  else
    ZDOTDIR=$MEU_TERMINAL_USER_ZDOTDIR
  fi
  unset _meu_dir MEU_TERMINAL_USER_ZDOTDIR MEU_TERMINAL_ZDOTDIR_UNSET MEU_TERMINAL_SUGGEST
fi
