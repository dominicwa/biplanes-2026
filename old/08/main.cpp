#include "SDL/SDL.h"
#include "SDL/SDL_image.h"

const int SCREEN_WIDTH = 1028;
const int SCREEN_HEIGHT = 768;
const int SCREEN_BPP = 32;
const Uint32 SCREEN_FLAGS = SDL_SWSURFACE;

const char *WINDOW_TITLE = "BiplanesSDL";
const char *SYSTEM_TITLE = "bpsdl";

const Uint8 SCREEN_BACKGROUND_R = 0x33;
const Uint8 SCREEN_BACKGROUND_G = 0x11;
const Uint8 SCREEN_BACKGROUND_B = 0x22;

const Uint8 SPRITE_BACKGROUND_R = 0xFF; // this colour
const Uint8 SPRITE_BACKGROUND_G = 0xFF; // cannot appear
const Uint8 SPRITE_BACKGROUND_B = 0x00; // in any sprite

const int HUT_X = 280;
const int HUT_Y = 315;

const int PLAYER_FRAMES = 12;
const int PLAYER_FRAME_SIZE = 32;

SDL_Surface *Load_Surface(char *filename) {
	SDL_Surface* loadedImage = NULL;
	SDL_Surface* optimizedImage = NULL;

	loadedImage = IMG_Load( filename );
	if( loadedImage != NULL ) {
		optimizedImage = SDL_DisplayFormat( loadedImage );
		SDL_FreeSurface( loadedImage );
	}

	if( optimizedImage != NULL )
	{
		Uint32 colorkey = SDL_MapRGB( optimizedImage->format, 
			SPRITE_BACKGROUND_R, SPRITE_BACKGROUND_G, SPRITE_BACKGROUND_B );
		SDL_SetColorKey( optimizedImage, SDL_RLEACCEL | SDL_SRCCOLORKEY, colorkey );
	}

	return optimizedImage;
}

void DrawVerticalGradient(SDL_Surface* surface, SDL_Color colours[], int numColours) {
	int y, c1, c2, w, h;
	Uint8 r, g, b;
	SDL_Rect dest;
	Uint32 pixelcolor;

	w = surface->w;
	h = surface->h;

	c1 = 0;
	c2 = 0;

	if (numColours > 1) {
		c2 = 1;
	}

	int inc = h/(numColours-1);

	y = 0;
	int currInc = 0;
	while (y < h) {
		r = (colours[c2].r * currInc / inc) + (colours[c1].r * (inc - currInc) / inc);
		g = (colours[c2].g * currInc / inc) + (colours[c1].g * (inc - currInc) / inc);
		b = (colours[c2].b * currInc / inc) + (colours[c1].b * (inc - currInc) / inc);

		dest.x = 0;
		dest.y = y;
		dest.w = w;
		dest.h = 1;

		pixelcolor = SDL_MapRGB(surface->format, r, g, b);

		SDL_FillRect(surface, &dest, pixelcolor);
		y++;
		
		currInc++;
		if (currInc > inc) {
			c1++;
			c2++;
			currInc = 0;
		}
	}
}

void Draw_Surface(int x, int y, SDL_Surface* source, SDL_Surface* destination, SDL_Rect* clip = NULL) {
	SDL_Rect offset;

	offset.x = x;
	offset.y = y;

	SDL_BlitSurface( source, clip, destination, &offset );
}

int main(int argc, char* args[]) {
	SDL_Surface *screen;
	SDL_Surface *background;
	SDL_Surface *player1;
	SDL_Surface *player2;
	SDL_Surface *hills;
	SDL_Surface *hut;

	SDL_Rect playerClips[PLAYER_FRAMES];

	/* Initialize SDL */

	if ( SDL_Init( SDL_INIT_VIDEO | SDL_INIT_AUDIO | SDL_INIT_TIMER ) < 0 )
	{
		fprintf( stderr, "SDL initialization failed: %s\n",
			SDL_GetError( ) );
		SDL_Quit( );
	} atexit(SDL_Quit);
	
	screen = SDL_SetVideoMode( SCREEN_WIDTH, SCREEN_HEIGHT, SCREEN_BPP, SCREEN_FLAGS );

	if ( screen == NULL )
	{
		fprintf( stderr, "Video mode %dx%d failed: %s\n",
			SCREEN_WIDTH, SCREEN_HEIGHT, SDL_GetError() );
		SDL_Quit( );
	}

	SDL_WM_SetCaption(WINDOW_TITLE, SYSTEM_TITLE);

	/* Load and draw background surface to the screen */

	SDL_FillRect(screen, NULL, SDL_MapRGB(screen->format, 
		SCREEN_BACKGROUND_R, SCREEN_BACKGROUND_G, SCREEN_BACKGROUND_B));

	SDL_Color gradientColours[] = {
		{33, 99, 206},
		{33, 82, 206},
		{16, 66, 189},
		{16, 49, 173},
		{16, 33, 156},
		{16, 16, 140},
		{0, 0, 115},
		{0, 0, 99},
		{0, 0, 82},
		{16, 0, 66},
		{33, 0, 49},
		{49, 0, 33},
		{66, 0, 16},
		{82, 16, 0},
		{99, 33, 0},
		{99, 49, 0},
		{99, 66, 0}
	};

	DrawVerticalGradient(screen, gradientColours, 17);

	/* Load and draw the hills */

	hills = Load_Surface("gfx/hills.png");

	for (int i = 0; i < SCREEN_WIDTH; i+=hills->w) {
		Draw_Surface( i, SCREEN_HEIGHT-hills->h, hills, screen );
	}

	/* Load the draw hut surface to the screen */

	hut = Load_Surface("gfx/hut.png");
	Draw_Surface( (SCREEN_WIDTH/2)-(hut->w/2), SCREEN_HEIGHT-(hut->h), hut, screen );

	/* Load player sprite surfaces and setup clipping rectangles */

	player1 = Load_Surface("gfx/player1.png");
	player2 = Load_Surface("gfx/player2.png");

	for (int i = 0; i < PLAYER_FRAMES; i++)
	{
		playerClips[i].x = i * PLAYER_FRAME_SIZE;
		playerClips[i].y = 0;
		playerClips[i].w = PLAYER_FRAME_SIZE;
		playerClips[i].h = PLAYER_FRAME_SIZE;
	}

	/* Enter game event loop */

	SDL_Event Event;
	int exit = 0;

	while (exit == 0)
	{

		while ( SDL_PollEvent(&Event) ) 
		{
			switch (Event.type) 
			{
				case SDL_QUIT:
					exit = 1;
					break;
			}
		}

		SDL_Flip( screen ); // render the screen surface

	}

	SDL_Quit( );

	return 0;
}