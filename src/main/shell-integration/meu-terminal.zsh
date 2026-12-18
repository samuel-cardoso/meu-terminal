# Meu Terminal's additions to zsh, loaded after your own ~/.zshrc.
#
# - Suggestions: as you type, the rest of the newest matching command from
#   your history shows in grey. → or End takes it; anything else ignores it.
#   Nothing leaves your computer: zsh reads its own history.
# - Selecting: Shift with the arrows (and with ⌥ or ⌘) selects text, and
#   typing or deleting replaces what is selected, like in a text editor.

[[ -o interactive ]] || return 0
zmodload zsh/parameter zsh/zle 2>/dev/null || return 0
autoload -Uz add-zle-hook-widget 2>/dev/null || return 0

typeset -g _meu_shown=''

# --- Suggestions -----------------------------------------------------------

# Keeps zsh-autosuggestions' job for people who already use it.
if [[ ${MEU_TERMINAL_SUGGEST:-1} == 1 ]] && (( ! ${+functions[_zsh_autosuggest_start]} )); then
  typeset -g _meu_suggest=1
fi

_meu_clear_suggestion() {
  if [[ -n $_meu_shown ]]; then
    region_highlight=( "${(@)region_highlight:#$_meu_shown}" )
    _meu_shown=''
  fi
  POSTDISPLAY=''
}

_meu_show_suggestion() {
  emulate -L zsh
  _meu_clear_suggestion
  (( _meu_suggest )) || return 0
  # Only while typing at the end of a one-line command, with nothing selected.
  (( CURSOR == $#BUFFER && ! REGION_ACTIVE && $#BUFFER > 0 )) || return 0
  [[ $BUFFER == *$'\n'* || $PENDING -gt 0 || -n $KEYS_QUEUED_COUNT && $KEYS_QUEUED_COUNT -gt 0 ]] && return 0
  local match=${history[(r)${(b)BUFFER}*]}
  [[ -n $match && $match != $BUFFER && $match != *$'\n'* ]] || return 0
  POSTDISPLAY=${match#$BUFFER}
  _meu_shown="$#BUFFER $(( $#BUFFER + $#POSTDISPLAY )) fg=8"
  region_highlight+=( "$_meu_shown" )
}

_meu_accept_suggestion() {
  BUFFER+=$POSTDISPLAY
  CURSOR=$#BUFFER
  _meu_clear_suggestion
}

# → and ⌃F: take the suggestion at the end of the line, else move right.
meu-forward-char() {
  REGION_ACTIVE=0
  if [[ -n $POSTDISPLAY ]] && (( CURSOR == $#BUFFER )); then
    _meu_accept_suggestion
  else
    zle .forward-char
  fi
}

# End and ⌘→: take the suggestion, else go to the end of the line.
meu-end-of-line() {
  REGION_ACTIVE=0
  if [[ -n $POSTDISPLAY ]]; then
    _meu_accept_suggestion
  else
    zle .end-of-line
  fi
}

# Never leave grey text behind in the scrollback.
_meu_line_finish() { _meu_clear_suggestion }

add-zle-hook-widget line-pre-redraw _meu_show_suggestion
add-zle-hook-widget line-finish _meu_line_finish

# --- Selecting with Shift ---------------------------------------------------

_meu_select() {
  (( REGION_ACTIVE )) || { MARK=$CURSOR; REGION_ACTIVE=1 }
  zle $1
}
meu-select-left() { _meu_select .backward-char }
meu-select-right() { _meu_select .forward-char }
meu-select-word-left() { _meu_select .backward-word }
meu-select-word-right() { _meu_select .forward-word }
meu-select-to-start() { _meu_select .beginning-of-line }
meu-select-to-end() { _meu_select .end-of-line }

meu-backward-char() { REGION_ACTIVE=0; zle .backward-char }
meu-beginning-of-line() { REGION_ACTIVE=0; zle .beginning-of-line }

# Deleting with a selection deletes the selection.
meu-backward-delete-char() {
  if (( REGION_ACTIVE )); then zle .kill-region; REGION_ACTIVE=0
  else zle .backward-delete-char; fi
}
meu-delete-char() {
  if (( REGION_ACTIVE )); then zle .kill-region; REGION_ACTIVE=0
  else zle .delete-char; fi
}

# Typing with a selection replaces it. Whatever typing did before still runs.
zle -A self-insert _meu_typed 2>/dev/null
meu-self-insert() {
  if (( REGION_ACTIVE )); then zle .kill-region; REGION_ACTIVE=0; fi
  zle _meu_typed
}

() {
  local name
  for name in meu-forward-char meu-end-of-line meu-select-left meu-select-right \
    meu-select-word-left meu-select-word-right meu-select-to-start meu-select-to-end \
    meu-backward-char meu-beginning-of-line meu-backward-delete-char meu-delete-char \
    meu-self-insert; do
    zle -N $name
  done
  zle -N self-insert meu-self-insert

  local map
  for map in emacs viins; do
    # Arrows, in both cursor-key modes, and Home/End.
    bindkey -M $map '^[[C' meu-forward-char '^[OC' meu-forward-char '^F' meu-forward-char
    bindkey -M $map '^[[D' meu-backward-char '^[OD' meu-backward-char
    bindkey -M $map '^[[F' meu-end-of-line '^[OF' meu-end-of-line '^E' meu-end-of-line
    bindkey -M $map '^[[H' meu-beginning-of-line '^[OH' meu-beginning-of-line
    bindkey -M $map '^A' meu-beginning-of-line
    # Shift, ⌥⇧ and ⌘⇧ with the arrows select.
    bindkey -M $map '^[[1;2D' meu-select-left '^[[1;2C' meu-select-right
    bindkey -M $map '^[[1;4D' meu-select-word-left '^[[1;4C' meu-select-word-right
    bindkey -M $map '^[[1;2H' meu-select-to-start '^[[1;2F' meu-select-to-end
    # ⌥← and ⌥→ move a word.
    bindkey -M $map '^[b' backward-word '^[f' forward-word
    bindkey -M $map '^?' meu-backward-delete-char '^H' meu-backward-delete-char
    bindkey -M $map '^[[3~' meu-delete-char
    # Shift+Enter arrives as ESC CR: a line break, also in vi mode.
    bindkey -M $map '^[^M' self-insert-unmeta
  done
}
