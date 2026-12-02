// gfx.cpp: implementation of the gfx class.
//
//////////////////////////////////////////////////////////////////////

#include "gfx.h"

#include <stdlib.h>
#include <math.h>

#include "SDL_Image.h"

//////////////////////////////////////////////////////////////////////
// Construction/Destruction
//////////////////////////////////////////////////////////////////////

gfx::gfx(SDL_Surface *surface)
{
	draw_surface	= surface;					// Setup pointer to the draw surface.
	original		= SDL_CreateRGBSurface(draw_surface->flags,draw_surface->w,draw_surface->h,draw_surface->format->BitsPerPixel,draw_surface->format->Rmask,draw_surface->format->Gmask,draw_surface->format->Bmask,draw_surface->format->Amask);

	// *** Default propertie values***
	properties.direction			= 90.0;

	properties.turn_delay			= 40;
	properties.turn_counter			= 0;

	properties.distance_delay		= 100;
	properties.max_distance_delay	= 100;
	properties.min_distance_delay	= 6;
	properties.distance_counter		= 0;
	properties.distance_moved		= 3;

	properties.vel_delay			= 10;
	properties.vel_counter			= 0;
	properties.vel_amount			= 1;
	// *******************************

	pic_loaded	 = false;
}

gfx::~gfx()
{

	// Clear up. (Free all surfaces.)
	SDL_FreeSurface(original);
	if (pic_loaded) { for (int i = 0; i < num_frames; i++) { SDL_FreeSurface(picture[i]); } }
	
}

void gfx::LoadPicture(char *filename)
{

	// Allocate memory for a single image to be stored in the picture array.
	// (Is this a Win32 only method?)

	picture	= (SDL_Surface **) malloc (sizeof(SDL_Surface));

	// Load the image file into the first (and only) surface.

	//if ((picture[0] = SDL_LoadBMP(Filename)) != NULL) // use this if no SDL_Image lib
	if ((picture[0] = IMG_Load(filename)) != NULL)
	{
		// If loaded ok (otherwise, application will exit and error recorded in stderr.txt)...

		num_frames		= 1;		// Number of frames (should always be one).
		curr_frame	= 0;		// Current frame (should always be zero).
		
		// Setup the initial curr_pos of the image.

		curr_pos.x  = 0;
		curr_pos.y  = 0;
		curr_pos.w	= picture[0]->w;		// All frames will be the same width and height.
		curr_pos.h	= picture[0]->h;

		new_pos   = curr_pos;
		real_pos  = curr_pos;
		clip_area = curr_pos;

		// Setup the storage surface with the same attributes as the draw sufrace.

		original	= SDL_CreateRGBSurface(draw_surface->flags,curr_pos.w,curr_pos.h,draw_surface->format->BitsPerPixel,draw_surface->format->Rmask,draw_surface->format->Gmask,draw_surface->format->Bmask,draw_surface->format->Amask);

		// Blits the pixels at the curr_pos from the draw surface to the storage surface.

		SDL_BlitSurface(draw_surface, &curr_pos, original, NULL);

		pic_loaded = true;
	}
}

void gfx::LoadPictureSet(char *filename, int f_horiz, int f_vert)
{

	SDL_Surface *thebigpicture;		// The big picture containing a set of images.
	SDL_Rect	frame_location;		// A section of the big picture containing a single frame image.

	// Load the big picture into the surface.
	
	//if ((TheBigPicture = SDL_LoadBMP(Filename)) != NULL) // use this if no SDL_Image lib
	if ((thebigpicture = IMG_Load(filename)) != NULL)
	{

		// Number of frames = number of defined frames along the horizontal (hrames)
		// multiplied by those along the vertical (vframes) - needs to be even if vframes > 1!

		num_frames		= f_horiz * f_vert;

		// The width of each frame and height of each frame is forced to be the same here.
		// To ensure the frame curr_pos is inside the maxium width/height of the
		// the big picture we *lower bound* the following division calculations.

		frame_location.w	= int(floor(double(thebigpicture->w / f_horiz)));
		frame_location.h	= int(floor(double(thebigpicture->h / f_vert)));

		// Allocate memory for all frame images to be stored in the picture array.
		// (Is this a Win32 only method?)

		picture			= (SDL_Surface **) malloc (num_frames * sizeof(SDL_Surface));

		int pointer = 0;	// So we can move through the picture array.

		// Move along the big picture from left to right for each row.

		for (int y = 0; y < thebigpicture->h; y+=frame_location.h)
		{
			for (int x = 0; x < thebigpicture->w; x+=frame_location.w)
			{

				// curr_pos the rect section over the big picture.

				frame_location.x		= x;
				frame_location.y		= y;
				
				// Create a surface with identical properties to the big picture,
				// only clipped to the size of a frame.

				picture[pointer]	= SDL_CreateRGBSurface(thebigpicture->flags,frame_location.w,frame_location.h,thebigpicture->format->BitsPerPixel,thebigpicture->format->Rmask,thebigpicture->format->Gmask,thebigpicture->format->Bmask,thebigpicture->format->Amask);

				// Blits the pixel data at the frame curr_pos of the big picture
				// onto the surface in the picture array.

				SDL_BlitSurface(thebigpicture, &frame_location, picture[pointer], NULL);

				pointer++;	// Move to the next surface curr_pos in the picture array.
			}
		}

		curr_frame			= 0;		// Current frame (the first).

		// Setup the initial curr_pos of the image.

		curr_pos.x  = 0;
		curr_pos.y  = 0;
		curr_pos.w	= picture[0]->w;		// All frames will be the same width and height.
		curr_pos.h	= picture[0]->h;

		new_pos   = curr_pos;
		real_pos  = curr_pos;
		clip_area = curr_pos;

		// Setup the storage surface with the same attributes as the draw sufrace.

		original	= SDL_CreateRGBSurface(draw_surface->flags,curr_pos.w,curr_pos.h,draw_surface->format->BitsPerPixel,draw_surface->format->Rmask,draw_surface->format->Gmask,draw_surface->format->Bmask,draw_surface->format->Amask);

		// Blits the pixels at the curr_pos from the draw surface to the storage surface.

		SDL_BlitSurface(draw_surface, &curr_pos, original, NULL);

		// Clear up.

		SDL_FreeSurface(thebigpicture);

		pic_loaded = true;
	}

}

void gfx::BuildRectBounds()
{

	bounds = (gfx_polygon *) malloc (num_frames * sizeof(gfx_polygon));

	for (int i = 0; i < num_frames; i++)
	{

		// Set initial boundaries to max.
		bounds[i].coords[0][0] = 0;				// *  .
		bounds[i].coords[0][1] = 0;				// .  .

		bounds[i].coords[1][0] = picture[i]->w; // .  *
		bounds[i].coords[1][1] = 0;				// .  .

		bounds[i].coords[2][0] = picture[i]->w;	// .  .
		bounds[i].coords[2][1] = picture[i]->h;	// .  *

		bounds[i].coords[3][0] = 0;				// .  .
		bounds[i].coords[3][1] = picture[i]->h;	// *  .

		SDL_LockSurface(picture[i]);

		for (int k = 0; k < picture[i]->h; k++)
		{
			for (int j = 0; j < picture[i]->w; j++)
			{
				// TODO : build rectangle bound around each frame surface.
			}
		}

		SDL_UnlockSurface(picture[i]);
	}


	//printf("%f",PerpAngle(2,0,2,3,5,2));

}

void gfx::SetDrawTransCol(int r, int g, int b)
{
	if (pic_loaded)
	{
		// Set the transparent colour in each frame of the image.

		for (int i = 0; i < num_frames; i++)
		{
			SDL_SetColorKey(picture[i], SDL_SRCCOLORKEY, SDL_MapRGB(picture[i]->format,r,g,b));
		}
	}
}


void gfx::SetTransparency(unsigned int amount)
{
	if (pic_loaded)
	{
		// Set the transparent colour in each frame of the image.

		for (int i = 0; i < num_frames; i++)
		{
			SDL_SetAlpha(picture[i], SDL_SRCALPHA, amount);
		}
	}
}

void gfx::SetPosition(int x, int y)
{

	// TODO: This bit is hard coded atm :(

	if (pic_loaded)
	{
		// Update the real position.
		real_pos.x += x;
		real_pos.y += y;

		// Update the next draw position.
		new_pos.x = curr_pos.x + x;
		new_pos.y = curr_pos.y + y;
		new_pos.w = picture[0]->w;
		new_pos.h = picture[0]->h;

		// Reset clip area.

		clip_area.x = 0;
		clip_area.y = 0;
		clip_area.w = picture[0]->w;
		clip_area.h = picture[0]->h;

		// <---- ||
		if (real_pos.x < 0)
		{
			real_pos.x  = 0;
			new_pos.x   = 0;
			//new_pos.w   = real_pos.x + picture[0]->w;

			//clip_area.x = -real_pos.x;
			//clip_area.w = real_pos.x + picture[0]->w;
		}

		// || ---->
		if (real_pos.x > 640-picture[0]->w)
		{
			real_pos.x  = 640-picture[0]->w;
			new_pos.x   = 640-picture[0]->w;
			//new_pos.w   = 640-real_pos.x;

			//clip_area.x = 0;
			//clip_area.w = 640-real_pos.x;
		}

		// ^
		// |
		// |
		// -
		// -
		if (real_pos.y < 0)
		{
			real_pos.y  = 0;
			new_pos.y   = 0;
		}

		// -
		// -
		// |
		// |
		// v
		if (real_pos.y > 375-picture[0]->h)
		{
			real_pos.y = 375-picture[0]->h; 
			new_pos.y  = 375-picture[0]->h;
		}
	}
}

void gfx::SetFrame(int number)
{

	if (pic_loaded)
	{
		// Make sure there *is* a frame at the passed in Number position.

		if (number >= 0 && number < num_frames) 
		{
			curr_frame = number;
		}
	}

}

void gfx::SetFramebyAngle(double angle)
{

	if (pic_loaded)
	{
		// Ensure the Angle passed in is between 0 and 360 degrees.

		int cycles	= int(floor(angle / 360.00));
		angle		= angle - (cycles * 360);

		// Find the closest frame to the Angle.

		double angleperframe = 360.00 / double(num_frames);
		curr_frame = int (angle / angleperframe);
	}

}

void gfx::NextFrame()
{
	if (pic_loaded)
	{
		properties.turn_counter++;
		if (properties.turn_counter >= properties.turn_delay)
		{
			curr_frame++;
			if (curr_frame == num_frames) {curr_frame = 0;}

			properties.turn_counter = 0;
			properties.direction += -(360/num_frames);
		}
	}
}

void gfx::PrevFrame()
{
	if (pic_loaded)
	{
		properties.turn_counter++;
		if (properties.turn_counter >= properties.turn_delay)
		{
			curr_frame--;
			if (curr_frame == -1) {curr_frame = num_frames-1;}

			properties.turn_counter = 0;
			properties.direction += (360/num_frames);
		}
	}
}

void gfx::MoveInDirection()
{
	if (pic_loaded)
	{
		if (properties.distance_delay < properties.max_distance_delay)
		{
			properties.distance_counter++;
			if (properties.distance_counter >= properties.distance_delay)
			{
				// Set new curr_pos. (Proned to possible inaccuracy?)
				int x = int(sin((properties.direction) * DEG_TO_RAD) * properties.distance_moved);
				int y = int(cos((properties.direction) * DEG_TO_RAD) * properties.distance_moved);

				SetPosition(x,y);

				properties.distance_counter = 0;	
			}
		}
	}
}

void gfx::ApplyGravity()
{
	if (pic_loaded)
	{


	}
}

void gfx::MoveFaster()
{
	if (pic_loaded)
	{
		if (properties.distance_delay > properties.min_distance_delay)
		{
			properties.vel_counter++;
			if (properties.vel_counter >= properties.vel_delay)
			{
				properties.distance_delay -= properties.vel_amount;
				properties.vel_counter = 0;
			}
		}
		else
		{
			properties.distance_delay = properties.min_distance_delay;
		}
	}
}

void gfx::MoveSlower()
{
	if (pic_loaded)
	{
		if (properties.distance_delay < properties.max_distance_delay)
		{
			properties.vel_counter++;
			if (properties.vel_counter >= properties.vel_delay)
			{
				properties.distance_delay += properties.vel_amount;
				properties.vel_counter = 0;
			}
		}
		else
		{
			properties.distance_delay = properties.max_distance_delay;
		}
	}
}

void gfx::RestoreOriginal()
{
	if (pic_loaded)
	{
		SDL_BlitSurface(original, NULL, draw_surface, &curr_pos);
	}
}

void gfx::BackupDrawSurface()
{
	if (pic_loaded)
	{
		SDL_BlitSurface(draw_surface, &new_pos, original, NULL);
	}
}

void gfx::DrawPicture()
{
	if (pic_loaded)
	{
		SDL_BlitSurface(picture[curr_frame], &clip_area, draw_surface, &new_pos);
	}
}

void gfx::UpdateDrawSurface()
{
	if (pic_loaded)
	{
		SDL_UpdateRects(draw_surface, 1, &curr_pos);
		SDL_UpdateRects(draw_surface, 1, &new_pos);
		curr_pos = new_pos;
	}
}

void gfx::Draw()
{
	RestoreOriginal();
	BackupDrawSurface();
	DrawPicture();
	UpdateDrawSurface();
}

void gfx::Clear()
{
	RestoreOriginal();
	UpdateDrawSurface();
}


int gfx::GetCurrFrame()
{
	return curr_frame;
}

int gfx::GetNumFrames()
{
	return num_frames;
}

//////////////////////////////////////////////////////////////////////
// Private Member Functions
//////////////////////////////////////////////////////////////////////

double gfx::PerpAngle(int check_x, int check_y, int x1, int y1, int x2, int y2)
{
	double	mid_x = (double(x1) + double(x2)) / 2;
	double	mid_y = (double(y1) + double(y2)) / 2;

	double  gradient  = (double(y2) - double(y1)) / (double(x2)- double(x1));

	// hypot. length...

	double  hyp = mid_y - ((mid_x-double(check_x)) * gradient);

	// adjacent length...

	double  adj = sqrt(((mid_x-double(check_x))*(mid_x-double(check_x))) + ((mid_y-double(check_y))*(mid_y-double(check_y))));

	// debug output :)
	/*
	printf("check point = (%d,%d)\n\n", check_x, check_y);
	printf("point one   = (%d,%d)\n", x1, y1);
	printf("point two   = (%d,%d)\n\n", x2, y2);
	printf("mid_x = %f\n", mid_x);
	printf("mid_y = %f\n", mid_y);
	printf("gradient = %f\n\n", gradient);
	printf("hypo length = %f\n", hyp);
	printf("adjacent length = %f\n", adj);
	*/

	return  acos(adj/hyp) * 180 / PI;
}
