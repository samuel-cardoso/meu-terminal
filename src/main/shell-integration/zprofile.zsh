# Runs your .zprofile, as a login shell would.
_meu_dir=$ZDOTDIR
if [[ -f "$MEU_TERMINAL_USER_ZDOTDIR/.zprofile" ]]; then
  ZDOTDIR=$MEU_TERMINAL_USER_ZDOTDIR
  . "$MEU_TERMINAL_USER_ZDOTDIR/.zprofile"
fi
ZDOTDIR=$_meu_dir
