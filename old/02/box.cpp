// box.cpp: implementation of the box class.
//
//////////////////////////////////////////////////////////////////////

#include "box.h"

//////////////////////////////////////////////////////////////////////
// Construction/Destruction
//////////////////////////////////////////////////////////////////////

box::box(SDL_Surface *surface)
{
	draw_surface	= surface;			// Setup pointer to the draw surface.

	fill_rgb[0]		= 0;
	fill_rgb[1]		= 0;
	fill_rgb[2]		= 0;

	alpha			= 255;

	border_rgb[0]	= 0;
	border_rgb[1]	= 0;
	border_rgb[2]	= 0;
	border_size		= 0;

	box_built		= false;
}

box::~box()
{
	if (box_built)
	{
		SDL_FreeSurface(original);
		SDL_FreeSurface(thebox);
	}
}

void box::SetFillDetails(int r, int g, int b, unsigned int alpha_amount)
{

	if (r >= 0 && r <= 255 &&
		g >= 0 && g <= 255 &&
		b >= 0 && b <= 255)
	{
		fill_rgb[0] = r;
		fill_rgb[1] = g;
		fill_rgb[2] = b;
	}

	if (alpha_amount <= 255) {alpha = alpha_amount;}
}

void box::SetBorderDetails(int r, int g, int b, int size)
{
	if (r >= 0 && r <= 255 &&
		g >= 0 && g <= 255 &&
		b >= 0 && b <= 255)
	{
		border_rgb[0] = r;
		border_rgb[1] = g;
		border_rgb[2] = b;
	}

	if (size >= 0) {border_size = size;}
}

void box::Draw(int x, int y, int w, int h)
{
	RestoreOriginal();
	BuildBox(x,y,w,h);
	BackupDrawSurface();
	DrawBox();
	UpdateDrawSurface();
}

void box::Clear()
{
	if (box_built)
	{
		SDL_BlitSurface(original, NULL, draw_surface, &position);
		SDL_UpdateRects(draw_surface, 1, &position);
	}
}

//////////////////////////////////////////////////////////////////////
// Private Member Functions
//////////////////////////////////////////////////////////////////////

void box::RestoreOriginal()
{
	if (box_built)
	{
		SDL_BlitSurface(original, NULL, draw_surface, &position);
	}
}

void box::BuildBox(int x, int y, int w, int h)
{

	position.x	= x;
	position.y	= y;
	position.w	= w;
	position.h	= h;

	if (box_built)
	{
		SDL_FreeSurface(original);
		SDL_FreeSurface(thebox);
	}

	original	 = SDL_CreateRGBSurface(draw_surface->flags,position.w,position.h,draw_surface->format->BitsPerPixel,draw_surface->format->Rmask,draw_surface->format->Gmask,draw_surface->format->Bmask,draw_surface->format->Amask);
	thebox		 = SDL_CreateRGBSurface(draw_surface->flags,position.w,position.h,draw_surface->format->BitsPerPixel,draw_surface->format->Rmask,draw_surface->format->Gmask,draw_surface->format->Bmask,draw_surface->format->Amask);

	if (w > (border_size*2) && h > (border_size*2))
	{
		fill_area.x = border_size;
		fill_area.y = border_size;
		fill_area.w = w - (border_size*2);
		fill_area.h = h - (border_size*2);

		SDL_FillRect(thebox, NULL, SDL_MapRGB(thebox->format,border_rgb[0],border_rgb[1],border_rgb[2]));
		SDL_FillRect(thebox, &fill_area, SDL_MapRGB(thebox->format,fill_rgb[0],fill_rgb[1],fill_rgb[2]));
	}
	else
	{
		SDL_FillRect(thebox, NULL, SDL_MapRGB(thebox->format,fill_rgb[0],fill_rgb[1],fill_rgb[2]));
	}

	SDL_SetAlpha(thebox, SDL_SRCALPHA, alpha);

	box_built =true;

}

void box::BackupDrawSurface()
{
	if (box_built)
	{
		SDL_BlitSurface(draw_surface, &position, original, NULL);
	}
}

void box::DrawBox()
{
	if (box_built)
	{
		SDL_BlitSurface(thebox, NULL, draw_surface, &position);
	}
}

void box::UpdateDrawSurface()
{
	if (box_built)
	{
		SDL_UpdateRects(draw_surface, 1, &position);
	}
}