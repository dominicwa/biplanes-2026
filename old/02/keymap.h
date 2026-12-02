#define BPE_ACTIONS		11

#define	BPE_P1FASTER	500
#define BPE_P1SLOWER	501
#define	BPE_P1LEFT		502
#define	BPE_P1RIGHT		503
#define BPE_P2FASTER	504
#define BPE_P2SLOWER	505
#define	BPE_P2LEFT		506
#define	BPE_P2RIGHT		507
#define BPE_TOGGLEFPS	700
#define BPE_CONSOLE		998
#define	BPE_EXIT		999

struct keymap
{
	SDLKey	key;		// SDL key reference
	int		action;		// e.g. BPE_P1FASTER
	int		type;		// 0 = stickey, 1 = switch, 2 = triggers
	bool	state;		// down/up, on/off, queued/not-queued
} keytable[BPE_ACTIONS] = 
{
	{SDLK_w,		BPE_P1FASTER,	0,	false},
	{SDLK_s,		BPE_P1SLOWER,	0,	false},
	{SDLK_a,		BPE_P1LEFT,		0,	false},
	{SDLK_d,		BPE_P1RIGHT,	0,	false},
	{SDLK_UP,		BPE_P2FASTER,	0,	false},
	{SDLK_DOWN,		BPE_P2SLOWER,	0,	false},
	{SDLK_LEFT,		BPE_P2LEFT,		0,	false},
	{SDLK_RIGHT,	BPE_P2RIGHT,	0,	false},
	{SDLK_f,		BPE_TOGGLEFPS,	1,	false},
	{SDLK_c,		BPE_CONSOLE,	1,	false},
	{SDLK_ESCAPE,	BPE_EXIT,		2,	false}
};
