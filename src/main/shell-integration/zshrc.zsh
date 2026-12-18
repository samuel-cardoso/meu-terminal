# Runs your .zshrc, then Meu Terminal's additions.
_meu_dir=$ZDOTDIR
# macOS's /etc/zshrc keeps history in $ZDOTDIR: keep it in your folder instead.
if [[ $HISTFILE == "$_meu_dir/.zsh_history" ]]; then
  HISTFILE="$MEU_TERMINAL_USER_ZDOTDIR/.zsh_history"
fi
ZDOTDIR=$MEU_TERMINAL_USER_ZDOTDIR
[[ -f "$ZDOTDIR/.zshrc" ]] && . "$ZDOTDIR/.zshrc"
[[ -f "$_meu_dir/meu-terminal.zsh" ]] && . "$_meu_dir/meu-terminal.zsh"
# From here on (.zlogin, and every shell started from this one) zsh uses
# your own folder, as if Meu Terminal had never changed it.
if [[ -n $MEU_TERMINAL_ZDOTDIR_UNSET ]]; then
  unset ZDOTDIR
fi
unset _meu_dir MEU_TERMINAL_USER_ZDOTDIR MEU_TERMINAL_ZDOTDIR_UNSET MEU_TERMINAL_SUGGEST
