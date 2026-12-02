// Includes

#define BPE_TITLE		"BiPlanes 2002 TE Build"
#define	BPE_VERSION		"Too Early"
#define TICK_INTERVAL	2

#include <stdlib.h>
#include <string.h>
#include <math.h>

#include "SDL.h"
#include "gfx.h"
#include "txt.h"
#include "box.h"

//

static  Uint32			next_time;

Uint32 time_left(void)
{
    Uint32 now;

    now = SDL_GetTicks();
    if(next_time <= now)
        return 0;
    else
        return next_time - now;
}

int main( int argc, char *argv[] )
{

// *** INITIALIZATION ***

// Create a screen surface to draw onto.

 	SDL_Surface *Screen;

// Initialize SDL (just video for now).

	if ( SDL_Init(SDL_INIT_VIDEO) < 0 )
	{
		fprintf(stderr, "Couldn't initialize SDL: %s\n", SDL_GetError());
		exit(1);
	}
	atexit(SDL_Quit); // TODO : look into specific clean up of SDL.

// Initialize the display.

	// TODO : These vars need to be user defineable!
	int		ScreenWidth	 = 640;
	int		ScreenHeight = 480;
	int		BitsPerPixel = 16;
	Uint32	InitFlags    = SDL_SWSURFACE;

	Screen = SDL_SetVideoMode(ScreenWidth, ScreenHeight, BitsPerPixel, InitFlags | SDL_HWPALETTE);
	// Note : Always use SDL_HWPALLETE, hence its forceful addition ;)

	if ( Screen == NULL )
	{
		fprintf(stderr, "Couldn't set %dx%d video mode: %s\n", ScreenWidth, ScreenHeight, SDL_GetError());
		exit(1);
	}

// Set the window manager title bar.

	SDL_WM_SetCaption(BPE_TITLE, "bp2k2");

// Create/Initialize Objects.

	// Background

	SDL_FillRect(Screen, NULL, SDL_MapRGB(Screen->format,51,17,34));

	gfx bg(Screen);
	bg.LoadPicture("classic/background.gif");
	bg.SetPosition(0,0);
	bg.Draw();

	// Player One
	gfx one(Screen);
	one.LoadPictureSet("classic/player1_set.bmp", 12, 1);
	one.SetDrawTransCol(255, 255, 255);
	one.SetPosition(8, 375-32);
	one.BuildRectBounds();

	// Player Two
	gfx two(Screen);
	two.LoadPictureSet("classic/player2_set.bmp", 12, 1);
	two.SetDrawTransCol(255, 255, 255);
	two.SetPosition(640-40, 375-32);
	two.properties.direction = 270;
	two.BuildRectBounds();

	// Hut
	gfx hut(Screen);
	hut.LoadPicture("classic/hut.bmp");
	hut.SetDrawTransCol(255,255,255);
	hut.SetPosition(280,315);

	// Clouds

	///gfx c_one(Screen);
	//c_one.LoadPicture("classic/cloud.gif");
	//c_one.SetDrawTransCol(0,0,0);
	//c_one.SetPosition(50,100);
	//c_one.properties.distance_delay = 80;

	// Hud Stuff (Debug Output)

	txt title(Screen);
	title.LoadMap("font/arial_10_grey_bold_10x15.bmp", 10, 10);
	title.SetDrawTransCol(0,0,0);
	title.SetBufferText("BiPlanes 2002 TE build", 0);
	title.Draw(420,465);

	txt play1info(Screen);
	play1info.LoadMap("font/arial_10_grey_bold_10x15.bmp", 10, 10);
	play1info.SetDrawTransCol(0,0,0);
	play1info.SetBufferText("Player 1\nKeys : WSAD", 0);
	play1info.Draw(0,375);

	txt play2info(Screen);
	play2info.LoadMap("font/arial_10_grey_bold_10x15.bmp", 10, 10);
	play2info.SetDrawTransCol(0,0,0);
	play2info.SetBufferText("     Player 2\nKeys : Arrows", 0);
	play2info.Draw(510,375);

	txt fps(Screen);
	fps.LoadMap("font/arial_10_grey_bold_10x15.bmp", 10, 10);
	fps.SetDrawTransCol(0,0,0);
	fps.SetBufferText("fps:", 0);

// *** ACTION/EVENT/TIMING HANDLING LOOP ***

	SDL_Event	Event;
	int			exit = 0;

	#include	"keymap.h"
	int			i;

	int			curr_fps = 0;
	Uint32		old_time = SDL_GetTicks();

	while ( !exit ) 
	{
		// * E.V.E.N.T . H.A.N.D.L.I.N.G *

		while ( SDL_PollEvent(&Event) ) 
		{
			switch (Event.type) 
			{

				// (exit)
				case SDL_QUIT:
					exit = 1;
					break;

				// (key pressed)
				case SDL_KEYDOWN:
					
					for (i = 0; i < BPE_ACTIONS; i++)
					{
						if (Event.key.keysym.sym == keytable[i].key)
						{
							switch (keytable[i].type)
							{
								case 0: keytable[i].state = true; break;
								case 1: if (keytable[i].state) {keytable[i].state = false;} else {keytable[i].state=true;} break;
								case 2: keytable[i].state = true; break;

								default: break;
							}
						}
					}

					break;
					
				// (key released)
				case SDL_KEYUP:

					for (i = 0; i < BPE_ACTIONS; i++)
					{
						if (Event.key.keysym.sym == keytable[i].key)
						{
							switch(keytable[i].type)
							{
								case 0: keytable[i].state = false; break;
								//case 1: break;
								//case 2: break;

								default: break;
							}
						}
					}

					break;
					
				default:
					break;
			}
		}

		// * A.C.T.I.O.N.S *
		
		one.RestoreOriginal();
		two.RestoreOriginal();
		//c_one.RestoreOriginal();
		one.BackupDrawSurface();
		two.BackupDrawSurface();
		//c_one.BackupDrawSurface();
		one.DrawPicture();
		two.DrawPicture();
		//c_one.DrawPicture();
		hut.DrawPicture();
		one.UpdateDrawSurface();
		two.UpdateDrawSurface();
		//c_one.UpdateDrawSurface();

		one.ApplyGravity();
		two.ApplyGravity();
		one.MoveInDirection();
		two.MoveInDirection();
		//c_one.MoveInDirection();
		
		// * COLLISION DETECTION *

		


		for (i = 0; i < BPE_ACTIONS; i++)
		{
			if (keytable[i].state == true)
			{
				switch (keytable[i].action)		// (all action types)
				{
					case BPE_P1FASTER:	one.MoveFaster();	break;
					case BPE_P1SLOWER:	one.MoveSlower();	break;
					case BPE_P1LEFT:	one.PrevFrame();	break;
					case BPE_P1RIGHT:	one.NextFrame();	break;
					case BPE_P2FASTER:	two.MoveFaster();	break;
					case BPE_P2SLOWER:	two.MoveSlower();	break;
					case BPE_P2LEFT:	two.PrevFrame();	break;
					case BPE_P2RIGHT:	two.NextFrame();	break;

					case BPE_TOGGLEFPS:
						curr_fps++;
						if ((SDL_GetTicks() - old_time) >= 1000)
						{
							char fps_text[12] = "";
							itoa(curr_fps, fps_text, 10);
							fps.AddBufferText(fps_text, 1);

							fps.Draw(5,465);

							fps.RemBufferText(strlen(fps_text), 1);

							curr_fps = 0;
							old_time = SDL_GetTicks();
						}
						break;

					case BPE_CONSOLE:
						break;

					case BPE_EXIT: exit = 1; break;

					default:break;
				}
			}

			if (keytable[i].state == false)		// (mainly for switch types)
			{
				switch (keytable[i].action)
				{

					/*
					case BPE_P1FASTER:	break;
					case BPE_P1SLOWER:	break;
					case BPE_P1LEFT:	break;
					case BPE_P1RIGHT:	break;
					case BPE_P2FASTER:	break;
					case BPE_P2SLOWER:	break;
					case BPE_P2LEFT:	break;
					case BPE_P2RIGHT:	break;
					*/

					case BPE_TOGGLEFPS:
						fps.Clear();
						break;

					case BPE_CONSOLE:
						break;

					/*
					case BPE_EXIT: break;
					*/

					default:break;
				}
			}
		}

		for (i = 0; i < BPE_ACTIONS; i++)		// (reset all now-completed queued triggers)
		{
			if (keytable[i].type == 2)
			{
				keytable[i].state = false;
			}
		}

		// * T.I.M.I.N.G * 

		// Delay

        SDL_Delay(time_left());
        next_time += TICK_INTERVAL;

	}

// *** CLEANUP ***

	//TODO : destroy all objects
	SDL_FreeSurface(Screen);
	SDL_Quit();

	return 0;
}
